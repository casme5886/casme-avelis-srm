'use server';

import { getCurrentUser } from '@/lib/auth/get-current-user';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/require-role';
import { uploadToR2 } from '@/lib/utils/r2-client';
import {
  BillzError,
  billzClients,
  billzLogin,
  billzProducts,
  billzShops,
  fetchImage,
  type BillzClient,
  type BillzProduct,
} from '@/lib/billz/client';

// =====================================================================
// BILLZ'DAN KO'CHIRISH — faqat bosh administrator (filialga bog'lanmagan admin).
// Billz kaliti HECH QAYERDA saqlanmaydi: bir marta kirib, qisqa muddatli
// access token olinadi va ko'chirish tugaguncha brauzer xotirasida turadi.
// Har bir yozuvda billz_id saqlanadi — qayta ishga tushirilsa takrorlanmaydi.
// =====================================================================

async function requireOwner() {
  const user = await requireRole(['admin']);
  if (user.branchId !== null && !user.isSuperadmin) {
    throw new Error("Billz'dan ko'chirishni faqat bosh administrator bajara oladi");
  }
  return user;
}

function msg(e: unknown) {
  return e instanceof BillzError || e instanceof Error ? e.message : 'Xatolik';
}

export async function billzConnectAction(secret: string): Promise<
  | { token: string; shops: { id: string; name: string }[]; productCount: number; clientCount: number; warehouses: { id: string; name: string }[] }
  | { error: string }
> {
  try {
    await requireOwner();
    const key = (secret ?? '').trim();
    if (key.length < 10) return { error: 'Billz kalitini kiriting' };
    const token = await billzLogin(key);
    const [shops, p, c] = await Promise.all([
      billzShops(token),
      billzProducts(token, 1, 1),
      billzClients(token, 1, 1).catch(() => ({ count: 0, clients: [] })),
    ]);
    const supabase = await createClient();
    const { data: wh } = await supabase.from('warehouses').select('id, name').eq('is_active', true).order('name');
    return { token, shops, productCount: p.count, clientCount: c.count, warehouses: (wh ?? []) as { id: string; name: string }[] };
  } catch (e) {
    return { error: msg(e) };
  }
}

const UNIT: Record<string, string> = {
  'шт': 'dona', 'шт.': 'dona', dona: 'dona', pcs: 'dona', 'штука': 'dona', ta: 'dona',
  kg: 'kg', 'кг': 'kg', l: 'litr', 'л': 'litr', litr: 'litr', m: 'metr', 'м': 'metr',
  'упак': 'quti', 'уп': 'quti', 'коробка': 'quti', quti: 'quti', 'флакон': 'flakon',
};
const unitOf = (p: BillzProduct) => UNIT[(p.measurement_unit?.short_name ?? p.measurement_unit?.name ?? '').trim().toLowerCase()] ?? 'dona';
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const genSku = () => `BZ-${Math.random().toString(36).slice(2, 8).toUpperCase()}${Date.now().toString().slice(-3)}`;

type Ctx = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  catCache: Map<string, string | null>;
  brandCache: Map<string, string | null>;
};

async function ensureCategory(ctx: Ctx, cats: BillzProduct['categories']) {
  if (!cats?.length) return null;
  // Eng ichki (boshqasining otasi bo'lmagan) kategoriya.
  const parentIds = new Set(cats.map((c) => c.parent_id).filter(Boolean));
  const leaf = cats.find((c) => !parentIds.has(c.id)) ?? cats[cats.length - 1];
  const chain: { id: string; name: string }[] = [];
  let cur: (typeof cats)[number] | undefined = leaf;
  const byId = new Map(cats.map((c) => [c.id, c]));
  while (cur && chain.length < 5) {
    chain.unshift({ id: cur.id, name: cur.name });
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  let parent: string | null = null;
  for (const c of chain) {
    const key: string = `${parent ?? ''}|${c.name.trim().toLowerCase()}`;
    if (ctx.catCache.has(key)) {
      parent = ctx.catCache.get(key)!;
      continue;
    }
    let q = ctx.supabase.from('categories').select('id').ilike('name', c.name.trim()).is('deleted_at', null).limit(1);
    q = parent ? q.eq('parent_id', parent) : q.is('parent_id', null);
    const { data: found } = await q;
    let id = (found?.[0]?.id as string | undefined) ?? null;
    if (!id) {
      const ins: { data: { id: string } | null } = await ctx.supabase.from('categories').insert({ name: c.name.trim(), parent_id: parent }).select('id').single();
      id = ins.data?.id ?? null;
    }
    ctx.catCache.set(key, id);
    parent = id;
  }
  return parent;
}

async function ensureBrand(ctx: Ctx, name?: string | null) {
  const n = (name ?? '').trim();
  if (!n) return null;
  const k = n.toLowerCase();
  if (ctx.brandCache.has(k)) return ctx.brandCache.get(k)!;
  const { data: found } = await ctx.supabase.from('brands').select('id').ilike('name', n).limit(1);
  let id = (found?.[0]?.id as string | undefined) ?? null;
  if (!id) {
    const { data } = await ctx.supabase.from('brands').insert({ name: n }).select('id').single();
    id = (data?.id as string | undefined) ?? null;
  }
  ctx.brandCache.set(k, id);
  return id;
}

function pricesOf(p: BillzProduct, priceShopId: string) {
  const sp = p.shop_prices?.find((s) => s.shop_id === priceShopId) ?? p.shop_prices?.find((s) => num(s.retail_price) > 0);
  const sale = num(sp?.retail_price);
  const cost = num(sp?.supply_price) || num(p.supply_price);
  const ws =
    p.product_supplier_stock?.find((s) => s.shop_id === priceShopId && num(s.wholesale_price) > 0) ??
    p.product_supplier_stock?.find((s) => num(s.wholesale_price) > 0);
  return { sale, cost, wholesale: num(ws?.wholesale_price) };
}

async function uniqueOrNull(ctx: Ctx, col: 'sku' | 'barcode', v?: string) {
  const val = (v ?? '').trim();
  if (!val) return null;
  const { data } = await ctx.supabase.from('products').select('id').eq(col, val).limit(1);
  return data?.length ? null : val;
}

async function importImages(ctx: Ctx, productId: string, p: BillzProduct) {
  const urls = [
    ...[...(p.photos ?? [])]
      .sort((a, b) => Number(b.is_main) - Number(a.is_main) || num(a.sequence) - num(b.sequence))
      .map((x) => x.photo_url),
    p.main_image_url_full ?? p.main_image_url ?? '',
  ].filter((u, i, arr) => u && arr.indexOf(u) === i).slice(0, 5);
  let order = 0;
  for (const url of urls) {
    const img = await fetchImage(url);
    if (!img) continue;
    const ext = img.type === 'image/png' ? 'png' : img.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `products/${productId}/billz-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const up = await uploadToR2(path, new Blob([img.data], { type: img.type }), { contentType: img.type, cacheControl: 'public, max-age=31536000, immutable' });
    if (up.error) continue;
    await ctx.supabase.from('product_images').insert({
      product_id: productId,
      storage_path: path,
      path_thumb_small: path,
      path_thumb_medium: path,
      path_thumb_large: path,
      is_cover: order === 0,
      display_order: order,
      original_format: img.type,
      file_size_bytes: img.data.byteLength,
      created_by: ctx.userId,
    });
    order++;
  }
}

async function receiveStock(ctx: Ctx, productId: string, p: BillzProduct, shopMap: Record<string, string>, cost: number, errors: string[]) {
  for (const s of p.shop_measurement_values ?? []) {
    const wh = shopMap[s.shop_id];
    const qty = num(s.active_measurement_value);
    if (!wh || qty <= 0) continue;
    const { error } = await ctx.supabase.rpc('receive_stock_batch', {
      p_product_id: productId,
      p_warehouse_id: wh,
      p_quantity: qty,
      p_cost_price: cost,
      p_created_by: ctx.userId,
    });
    if (error) errors.push(`${p.name} (qoldiq): ${error.message}`);
  }
}

export type BillzPageResult = { created: number; skipped: number; errors: string[]; done: boolean; fetched: number; error?: string };

/**
 * Bitta sahifani ko'chiradi. 1-bosqich ('base') — oddiy va ota mahsulotlar,
 * 2-bosqich ('variants') — variantlar (ota mahsulotga bog'lanadi).
 */
export async function billzImportProductsPageAction(input: {
  token: string;
  page: number;
  phase: 'base' | 'variants';
  priceShopId: string;
  shopMap: Record<string, string>;
  withImages: boolean;
}): Promise<BillzPageResult> {
  const res: BillzPageResult = { created: 0, skipped: 0, errors: [], done: false, fetched: 0 };
  try {
    const user = await requireOwner();
    const supabase = await createClient();
    const ctx: Ctx = { supabase, userId: user.id, catCache: new Map(), brandCache: new Map() };
    // Cloudflare 100 soniyalik chegarasiga sig'ishi uchun rasmlar bilan kichikroq sahifa.
    const LIMIT = input.withImages ? 15 : 50;
    const { products } = await billzProducts(input.token, input.page, LIMIT);
    res.fetched = products.length;
    res.done = products.length < LIMIT;

    const list = products.filter((p) => (input.phase === 'base' ? !p.parent_id : !!p.parent_id));
    if (!list.length) return res;

    const { data: existing } = await supabase.from('products').select('billz_id').in('billz_id', list.map((p) => p.id));
    const have = new Set((existing ?? []).map((r: any) => r.billz_id as string));

    for (const p of list) {
      if (have.has(p.id)) {
        res.skipped++;
        continue;
      }
      try {
        const { sale, cost, wholesale } = pricesOf(p, input.priceShopId);
        const categoryId = await ensureCategory(ctx, p.categories);
        const brandId = await ensureBrand(ctx, p.brand_name);
        const isParent = input.phase === 'base' && !!p.is_variative;

        let parentId: string | null = null;
        let attrs: Record<string, string> | null = null;
        if (input.phase === 'variants') {
          const { data: par } = await supabase.from('products').select('id, variant_options').eq('billz_id', p.parent_id!).maybeSingle();
          attrs = {};
          for (const a of p.product_attributes ?? []) {
            if (a.attribute_name && a.attribute_value) attrs[a.attribute_name] = a.attribute_value;
          }
          if (par) {
            parentId = par.id as string;
            // Ota mahsulotning variant parametrlarini to'ldiramiz (Rang: Qizil, Ko'k ...).
            const opts = [...(((par as any).variant_options ?? []) as { name: string; values: string[] }[])];
            let changed = false;
            for (const [k, v] of Object.entries(attrs)) {
              let o = opts.find((x) => x.name === k);
              if (!o) {
                o = { name: k, values: [] };
                opts.push(o);
                changed = true;
              }
              if (!o.values.includes(v)) {
                o.values.push(v);
                changed = true;
              }
            }
            if (changed) await supabase.from('products').update({ variant_options: opts, is_variant_parent: true }).eq('id', parentId);
          }
        }

        const sku = (await uniqueOrNull(ctx, 'sku', p.sku)) ?? genSku();
        const barcode = isParent ? null : await uniqueOrNull(ctx, 'barcode', p.barcode);
        const { data: created, error } = await supabase
          .from('products')
          .insert({
            sku,
            barcode,
            name_i18n: { uz: p.name, ru: p.name, en: p.name },
            description_i18n: p.description ? { uz: p.description } : {},
            category_id: categoryId,
            brand_id: brandId,
            unit: unitOf(p),
            cost_price: cost,
            sale_price: sale,
            wholesale_price: wholesale,
            is_variant_parent: isParent,
            variant_options: isParent ? [] : undefined,
            parent_id: parentId,
            variant_attributes: parentId && attrs && Object.keys(attrs).length ? attrs : undefined,
            billz_id: p.id,
          } as any)
          .select('id')
          .single();
        if (error || !created) {
          res.errors.push(`${p.name}: ${error?.message ?? 'saqlanmadi'}`);
          continue;
        }
        have.add(p.id);
        res.created++;
        if (!isParent) await receiveStock(ctx, created.id as string, p, input.shopMap, cost, res.errors);
        if (input.withImages) await importImages(ctx, created.id as string, p);
      } catch (e) {
        res.errors.push(`${p.name}: ${msg(e)}`);
      }
    }
    revalidatePath('/products');
    return res;
  } catch (e) {
    return { ...res, error: msg(e) };
  }
}

function normPhone(raw?: string) {
  const d = (raw ?? '').replace(/\D/g, '');
  if (d.length === 9) return `+998${d}`;
  if (d.length === 12 && d.startsWith('998')) return `+${d}`;
  if (d.length >= 9 && d.length <= 15) return `+${d}`;
  return null;
}

export async function billzImportClientsPageAction(input: { token: string; page: number }): Promise<BillzPageResult> {
  const res: BillzPageResult = { created: 0, skipped: 0, errors: [], done: false, fetched: 0 };
  try {
    await requireOwner();
    const supabase = await createClient();
    const LIMIT = 100;
    const { clients } = await billzClients(input.token, input.page, LIMIT);
    res.fetched = clients.length;
    res.done = clients.length < LIMIT;
    if (!clients.length) return res;

    const { data: ex } = await supabase.from('customers').select('billz_id').in('billz_id', clients.map((c) => c.id));
    const have = new Set((ex ?? []).map((r: any) => r.billz_id as string));
    const created: { id: string; phone: string }[] = [];

    for (const c of clients as BillzClient[]) {
      if (have.has(c.id)) {
        res.skipped++;
        continue;
      }
      const phones = (c.phone_numbers ?? []).map(normPhone).filter(Boolean) as string[];
      if (!phones.length) {
        res.skipped++;
        continue;
      }
      const { data: dup } = await supabase.from('customers').select('id').eq('phone', phones[0]).is('deleted_at', null).limit(1);
      if (dup?.length) {
        await supabase.from('customers').update({ billz_id: c.id } as any).eq('id', dup[0].id);
        res.skipped++;
        continue;
      }
      const name = [c.first_name, c.last_name].map((x) => (x ?? '').trim()).filter(Boolean).join(' ') || phones[0];
      const g = String(c.gender ?? '').toLowerCase();
      const gender = g === '1' || g === 'male' ? 'erkak' : g === '2' || g === 'female' ? 'ayol' : null;
      const birth = /^\d{4}-\d{2}-\d{2}/.test(c.birth_date ?? '') && !String(c.birth_date).startsWith('0001') ? String(c.birth_date).slice(0, 10) : null;
      const { data: insRow, error } = await supabase.from('customers').insert({
        full_name: name,
        phone: phones[0],
        ...(phones.length > 1 ? { extra_phones: phones.slice(1, 6) } : {}),
        ...(gender ? { gender } : {}),
        ...(birth ? { birth_date: birth } : {}),
        source: 'offline',
        billz_id: c.id,
      } as any).select('id').single();
      if (error) res.errors.push(`${name}: ${error.message}`);
      else {
        have.add(c.id);
        res.created++;
        if (insRow) created.push({ id: (insRow as any).id, phone: phones[0] });
      }
    }
    // Botda ro'yxatdan o'tgan xaridorlar shu do'konga avtomatik bog'lanadi
    if (created.length) {
      try {
        const u = await getCurrentUser();
        if (u?.tenantId) {
          const { linkImportedCustomersToBot } = await import('@/lib/telegram/customers');
          await linkImportedCustomersToBot(u.tenantId, created);
        }
      } catch (e) {
        console.error('[billz→bot link]', msg(e));
      }
    }
    revalidatePath('/customers');
    return res;
  } catch (e) {
    return { ...res, error: msg(e) };
  }
}
