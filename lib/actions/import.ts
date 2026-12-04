'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/require-role';

// =====================================================================
// EXCEL'DAN IMPORT — mahsulotlar (boshlang'ich qoldiq bilan) va mijozlar.
// Brauzer faylni o'qiydi va qatorlarni 50 tadan bo'lib yuboradi.
// Mavjud yozuvlar (bir xil SKU/shtrix-kod yoki telefon) o'tkazib yuboriladi.
// =====================================================================

const productRow = z.object({
  name: z.string().trim().min(1),
  sku: z.string().trim().optional(),
  barcode: z.string().trim().optional(),
  salePrice: z.number().min(0),
  costPrice: z.number().min(0).optional(),
  wholesalePrice: z.number().min(0).optional(),
  quantity: z.number().min(0).optional(),
  minQuantity: z.number().min(0).optional(),
  category: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  unit: z.string().trim().optional(),
});
export type ImportProductRow = z.infer<typeof productRow>;

export type ImportResult = { created: number; skipped: number; errors: { row: number; message: string }[] };

function autoSku(): string {
  return `SKU-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

const UNIT_ALIASES: Record<string, string> = {
  dona: 'dona', 'шт': 'dona', 'шт.': 'dona', 'штука': 'dona', pcs: 'dona', pc: 'dona', piece: 'dona',
  kg: 'kg', 'кг': 'kg', kilogram: 'kg',
  litr: 'litr', l: 'litr', 'л': 'litr', 'литр': 'litr', liter: 'litr', litre: 'litr',
  metr: 'metr', m: 'metr', 'м': 'metr', 'метр': 'metr', meter: 'metr',
  quti: 'quti', 'коробка': 'quti', 'упак': 'quti', box: 'quti',
  flakon: 'flakon', 'флакон': 'flakon', bottle: 'flakon',
};
/** Birlik nomini (uz/ru/en) tizim kodiga keltiradi. */
function normUnit(u?: string): string {
  const k = (u ?? '').trim().toLowerCase();
  return UNIT_ALIASES[k] ?? 'dona';
}

export async function importProductsAction(input: {
  rows: ImportProductRow[];
  warehouseId: string;
  offset: number;
}): Promise<ImportResult & { error?: string }> {
  const user = await requireRole(['admin', 'menejer']);
  const supabase = await createClient();
  const res: ImportResult = { created: 0, skipped: 0, errors: [] };
  if (!/^[0-9a-f-]{36}$/.test(input.warehouseId)) return { ...res, error: 'Omborni tanlang' };

  // Kategoriya va brendlarni nom bo'yicha topamiz yoki yaratamiz.
  const [{ data: cats }, { data: brands }] = await Promise.all([
    supabase.from('categories').select('id, name').is('deleted_at', null),
    supabase.from('brands').select('id, name'),
  ]);
  const catMap = new Map((cats ?? []).map((c: any) => [String(c.name).toLowerCase(), c.id as string]));
  const brandMap = new Map((brands ?? []).map((b: any) => [String(b.name).toLowerCase(), b.id as string]));

  async function catId(name?: string) {
    if (!name) return null;
    const k = name.toLowerCase();
    if (catMap.has(k)) return catMap.get(k)!;
    const { data } = await supabase.from('categories').insert({ name }).select('id').single();
    if (data) catMap.set(k, data.id);
    return data?.id ?? null;
  }
  async function brandId(name?: string) {
    if (!name) return null;
    const k = name.toLowerCase();
    if (brandMap.has(k)) return brandMap.get(k)!;
    const { data } = await supabase.from('brands').insert({ name }).select('id').single();
    if (data) brandMap.set(k, data.id);
    return data?.id ?? null;
  }

  // Mavjud SKU / shtrix-kodlar
  const skus = input.rows.map((r) => r.sku).filter(Boolean) as string[];
  const codes = input.rows.map((r) => r.barcode).filter(Boolean) as string[];
  const existing = new Set<string>();
  if (skus.length) {
    const { data } = await supabase.from('products').select('sku').in('sku', skus);
    (data ?? []).forEach((p: any) => existing.add('s:' + p.sku));
  }
  if (codes.length) {
    const { data } = await supabase.from('products').select('barcode').in('barcode', codes);
    (data ?? []).forEach((p: any) => existing.add('b:' + p.barcode));
  }

  for (let i = 0; i < input.rows.length; i++) {
    const rowNo = input.offset + i + 2; // Excel'dagi qator raqami (1-qator — sarlavha)
    const parsed = productRow.safeParse(input.rows[i]);
    if (!parsed.success) {
      res.errors.push({ row: rowNo, message: "Nomi yoki narxi noto'g'ri" });
      continue;
    }
    const r = parsed.data;
    if ((r.sku && existing.has('s:' + r.sku)) || (r.barcode && existing.has('b:' + r.barcode))) {
      res.skipped++;
      continue;
    }
    const { data: product, error } = await supabase
      .from('products')
      .insert({
        sku: r.sku || autoSku(),
        barcode: r.barcode || null,
        name_i18n: { uz: r.name, ru: r.name, en: r.name },
        description_i18n: {},
        category_id: await catId(r.category),
        brand_id: await brandId(r.brand),
        unit: normUnit(r.unit),
        cost_price: r.costPrice ?? 0,
        sale_price: r.salePrice,
        wholesale_price: r.wholesalePrice ?? 0,
      })
      .select('id')
      .single();
    if (error || !product) {
      res.errors.push({ row: rowNo, message: error?.message ?? 'Saqlanmadi' });
      continue;
    }
    if (r.sku) existing.add('s:' + r.sku);
    if (r.barcode) existing.add('b:' + r.barcode);

    if (r.quantity && r.quantity > 0) {
      const { error: stErr } = await supabase.rpc('receive_stock_batch', {
        p_product_id: product.id,
        p_warehouse_id: input.warehouseId,
        p_quantity: r.quantity,
        p_cost_price: r.costPrice ?? 0,
        p_created_by: user.id,
      });
      if (stErr) res.errors.push({ row: rowNo, message: `Qoldiq: ${stErr.message}` });
    }
    if (r.minQuantity !== undefined) {
      await supabase
        .from('warehouse_stock')
        .upsert({ product_id: product.id, warehouse_id: input.warehouseId, min_quantity: r.minQuantity }, { onConflict: 'product_id,warehouse_id' });
    }
    res.created++;
  }

  revalidatePath('/products');
  revalidatePath('/warehouse/stock');
  return res;
}

const customerRow = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().regex(/^\+?[0-9]{9,15}$/),
  address: z.string().trim().optional(),
});
export type ImportCustomerRow = z.infer<typeof customerRow>;

export async function importCustomersAction(input: { rows: ImportCustomerRow[]; offset: number }): Promise<ImportResult> {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();
  const res: ImportResult = { created: 0, skipped: 0, errors: [] };

  const phones = input.rows.map((r) => r.phone);
  const { data: ex } = await supabase.from('customers').select('phone').in('phone', phones).is('deleted_at', null);
  const existing = new Set((ex ?? []).map((c: any) => c.phone));

  const createdRows: { id: string; phone: string }[] = [];
  for (let i = 0; i < input.rows.length; i++) {
    const rowNo = input.offset + i + 2;
    const parsed = customerRow.safeParse(input.rows[i]);
    if (!parsed.success) {
      res.errors.push({ row: rowNo, message: "Ism yoki telefon noto'g'ri" });
      continue;
    }
    const r = parsed.data;
    if (existing.has(r.phone)) {
      res.skipped++;
      continue;
    }
    const { data: insRow, error } = await supabase.from('customers').insert({ full_name: r.name, phone: r.phone, address: r.address || null, source: 'offline' }).select('id').single();
    if (error) res.errors.push({ row: rowNo, message: error.message });
    else {
      existing.add(r.phone);
      res.created++;
      if (insRow) createdRows.push({ id: (insRow as any).id, phone: r.phone });
    }
  }
  // Botda ro'yxatdan o'tgan xaridorlar shu do'konga avtomatik bog'lanadi
  if (createdRows.length) {
    try {
      const { getCurrentUser } = await import('@/lib/auth/get-current-user');
      const u = await getCurrentUser();
      if (u?.tenantId) {
        const { linkImportedCustomersToBot } = await import('@/lib/telegram/customers');
        await linkImportedCustomersToBot(u.tenantId, createdRows);
      }
    } catch (e) {
      console.error('[excel→bot link]', e instanceof Error ? e.message : e);
    }
  }
  revalidatePath('/customers');
  return res;
}
