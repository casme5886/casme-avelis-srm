'use server';

import { getCurrentUser } from '@/lib/auth/get-current-user';

import { cleanExtraBarcodes } from '@/lib/utils/barcodes';
import { tokenOrFilters } from '@/lib/search';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth, requireOwner } from '@/lib/auth/require-role';
import { assertOwnWarehouse } from '@/lib/utils/branch-scope';
import { revalidatePath } from 'next/cache';
import { sanitizeSearchTerm } from '@/lib/utils';

type NameI18n = { uz: string; ru?: string; en?: string };

type CreateProductInput = {
  /** Ixtiyoriy — berilmasa avtomatik generatsiya qilinadi (generateSku()). */
  sku?: string;
  barcode?: string;
  extraBarcodes?: string[];
  nameI18n: NameI18n;
  descriptionI18n?: NameI18n;
  categoryId?: string;
  brandId?: string;
  unit?: string;
  costPrice: number;
  salePrice: number; // FAQAT dastlabki yaratishda to'g'ridan-to'g'ri kiritiladi
  imageUrl?: string;
  hasSerialTracking?: boolean;
  isBundle?: boolean;
  /** ✅ YANGI: og'irlik bo'yicha sotiladigan mahsulotmi. */
  isWeighted?: boolean;
  isOriginal?: boolean;
  freePrice?: boolean;
  /** ✅ YANGI: ulgurji savdo narxi — sale_price'dan mustaqil, hozircha faqat ma'lumot uchun. */
  wholesalePrice?: number;
  /** ✅ YANGI: asosiy yetkazib beruvchi — ixtiyoriy, faqat ma'lumot uchun. */
  primarySupplierId?: string;
  /** Ixtiyoriy: boshlang'ich minimal qoldiq chegarasi (kam qoldiq
   * ogohlantirishi shu qiymatga nisbatan ishlaydi). Bu `products` emas,
   * `warehouse_stock.min_quantity`ga yoziladi — shuning uchun mahsulot
   * yaratilgandan KEYIN alohida upsert qilinadi. */
  minQuantity?: number;
  /** ✅ FILIAL TUZATISHI: minQuantity qaysi ombor uchun ekanini aniq
   * ko'rsatish — berilmasa, oldin "birinchi faol ombor" tasodifiy
   * tanlanardi (POS'dagi asl ombor-noaniqligi xatosi bilan bir xil
   * turdagi kamchilik). Endi forma boshlang'ich miqdor uchun tanlagan
   * (yoki foydalanuvchining o'ziga biriktirilgan yagona) ombor id'si
   * shu yerga ham uzatiladi. */
  warehouseId?: string;
};

/** SKU kiritilmagan holatda avtomatik, taxminan noyob kod generatsiya
 * qiladi — sana-vaqt asosli prefiks + 4 ta tasodifiy belgi. `products.sku`
 * UNIQUE bo'lgani uchun, juda kam ehtimolli to'qnashuvda insert xato
 * beradi (foydalanuvchi qo'lda SKU kiritib qayta urinishi mumkin). */
function generateSku(): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SKU-${datePart}-${randomPart}`;
}

/**
 * Yangi mahsulot yaratadi. DIQQAT: bu yerda `salePrice` to'g'ridan-to'g'ri
 * kiritiladi (guard trigger faqat UPDATE'ni bloklaydi, INSERT'ni emas —
 * chunki yangi mahsulotda "eski narx" tushunchasi yo'q, tasdiqlash
 * oqimi shart emas).
 */
export async function createProductAction(input: CreateProductInput) {
  await (await import('@/lib/tenant/limits')).assertTenantWritable();
  const user = await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('products')
    .insert({
      sku: input.sku?.trim() || generateSku(),
      barcode: input.barcode ?? null,
      ...(input.extraBarcodes?.length ? { extra_barcodes: cleanExtraBarcodes(input.extraBarcodes, input.barcode) } : {}),
      name_i18n: input.nameI18n,
      description_i18n: input.descriptionI18n ?? {},
      category_id: input.categoryId ?? null,
      brand_id: input.brandId ?? null,
      unit: input.unit ?? 'dona',
      cost_price: input.costPrice,
      sale_price: input.salePrice,
      image_url: input.imageUrl ?? null,
      has_serial_tracking: input.hasSerialTracking ?? false,
      is_bundle: input.isBundle ?? false,
      is_weighted: input.isWeighted ?? false,
      ...(input.isOriginal && user.canSeeCost ? { is_original: true } : {}),
      free_price: input.freePrice ?? false,
      wholesale_price: input.wholesalePrice ?? 0,
      primary_supplier_id: input.primarySupplierId ?? null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Ixtiyoriy: min_quantity berilgan bo'lsa, markaziy (birinchi faol)
  // ombor uchun warehouse_stock qatorini oldindan yaratamiz. Bu qator
  // odatda birinchi kirim (receive_stock_batch) paytida avtomatik
  // yaratiladi, lekin min_quantity'ni ERTAROQ belgilash uchun bu yerda
  // ham (0 qoldiq bilan) tayyorlab qo'yamiz — shunda kam qoldiq
  // ogohlantirishi mahsulot birinchi marta kirim qilinmasdan oldin ham
  // to'g'ri ishlaydi.
  if (input.minQuantity !== undefined) {
    // ✅ Avval aniq ko'rsatilgan ombor (forma tanlagani) ishlatiladi;
    // faqat u berilmagan taqdirdagina "birinchi faol ombor"ga qaytamiz
    // (masalan API'dan to'g'ridan-to'g'ri chaqirilganda, orqaga moslik
    // uchun).
    let warehouseId = input.warehouseId;
    if (warehouseId) {
      // ✅ FILIAL CHEKLOVI: filial-admin faqat o'z ombori uchun
      // min_quantity belgilay oladi — boshqa filialning omborini
      // ko'rsatishga urinishi rad etiladi.
      await assertOwnWarehouse(supabase, user, warehouseId);
    } else {
      const { data: warehouse } = await supabase
        .from('warehouses')
        .select('id')
        .eq('is_active', true)
        .limit(1)
        .single();
      warehouseId = warehouse?.id;
    }

    if (warehouseId) {
      await supabase
        .from('warehouse_stock')
        .upsert(
          { product_id: data.id, warehouse_id: warehouseId, min_quantity: input.minQuantity },
          { onConflict: 'product_id,warehouse_id' }
        );
    }
  }

  revalidatePath('/products');
  return data;
}

/** Xatoni foydalanuvchiga tushunarli matnga aylantiradi (production'da `throw`
 * qilingan xato "Server Components render" deb yashiriladi — shuning uchun
 * forma uchun xatoni QAYTARAMIZ). */
function friendlyProductError(msg: string): string {
  if (/duplicate key.*sku|products_sku/i.test(msg)) return "Bu SKU allaqachon band — boshqasini kiriting yoki «Avto» tugmasini bosing";
  if (/duplicate key.*barcode/i.test(msg)) return "Bu shtrix-kod boshqa mahsulotda bor";
  if (/row-level security/i.test(msg)) return "Mahsulot qo'shishga ruxsatingiz yo'q";
  if (/limit|tarif|plan/i.test(msg)) return msg;
  return msg;
}

export async function createProductSafeAction(
  input: CreateProductInput
): Promise<{ product: Awaited<ReturnType<typeof createProductAction>>; error?: undefined } | { product?: undefined; error: string }> {
  try {
    return { product: await createProductAction(input) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/NEXT_REDIRECT/.test(msg)) throw e;
    console.error('[createProduct]', msg);
    return { error: friendlyProductError(msg) };
  }
}

type UpdateProductBasicInfoInput = {
  productId: string;
  nameI18n?: NameI18n;
  descriptionI18n?: NameI18n;
  categoryId?: string | null;
  brandId?: string | null;
  costPrice?: number; // eslatma: sale_price BU YERDA YO'Q — ataylab
  imageUrl?: string | null;
  isActive?: boolean;
  /** warehouse_stock.min_quantity — hozircha barcha omborlar uchun bir
   * xil qiymatga o'rnatiladi (loyihada hozircha 1 ta markaziy ombor). */
  minQuantity?: number;
  // ✅ YANGI: Yaratish formasida bor edi, Tahrirlashda yo'q edi —
  // endi ikkalasida ham bir xil maydonlar tahrirlanadi.
  unit?: string;
  isWeighted?: boolean;
  isOriginal?: boolean;
  freePrice?: boolean;
  hasSerialTracking?: boolean;
  wholesalePrice?: number;
  primarySupplierId?: string | null;
  /** Shtrix-kod (bo'sh satr — o'chiriladi) */
  barcode?: string | null;
  /** Qo'shimcha shtrix-kodlar */
  extraBarcodes?: string[];
};

/**
 * Mahsulotning ASOSIY (narxdan tashqari) maydonlarini yangilaydi.
 *
 * ⚠️ `sale_price` BU FUNKSIYADA ATAYLAB YO'Q. DB darajasidagi
 * `guard_direct_price_change` trigger buni baribir bloklardi, lekin
 * ilova darajasida ham foydalanuvchiga noto'g'ri signal bermaslik
 * uchun (masalan "nega saqlanmadi" degan chalkashlik) — narx
 * o'zgartirish uchun requestPriceChangeAction/adminSetPriceAction
 * ishlatilishi kerakligini aniq ko'rsatamiz.
 */
export async function updateProductBasicInfoAction(input: UpdateProductBasicInfoInput) {
  const actor = await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { productId, ...rest } = input;
  const updatePayload: Record<string, unknown> = {};

  if (rest.nameI18n !== undefined) updatePayload.name_i18n = rest.nameI18n;
  if (rest.descriptionI18n !== undefined) updatePayload.description_i18n = rest.descriptionI18n;
  if (rest.categoryId !== undefined) updatePayload.category_id = rest.categoryId;
  if (rest.brandId !== undefined) updatePayload.brand_id = rest.brandId;
  // Tan narxni faqat uni ko'rish huquqi bor xodim o'zgartiradi.
  if (rest.costPrice !== undefined && actor.canSeeCost) updatePayload.cost_price = rest.costPrice;
  if (rest.imageUrl !== undefined) updatePayload.image_url = rest.imageUrl;
  if (rest.isActive !== undefined) updatePayload.is_active = rest.isActive;
  if (rest.unit !== undefined) updatePayload.unit = rest.unit;
  if (rest.isWeighted !== undefined) updatePayload.is_weighted = rest.isWeighted;
  if (rest.isOriginal !== undefined && actor.canSeeCost) updatePayload.is_original = rest.isOriginal;
  if (rest.freePrice !== undefined) updatePayload.free_price = rest.freePrice;
  if (rest.hasSerialTracking !== undefined) updatePayload.has_serial_tracking = rest.hasSerialTracking;
  if (rest.wholesalePrice !== undefined) updatePayload.wholesale_price = rest.wholesalePrice;
  if (rest.primarySupplierId !== undefined) updatePayload.primary_supplier_id = rest.primarySupplierId;
  if (rest.barcode !== undefined) updatePayload.barcode = rest.barcode?.trim() ? rest.barcode.trim() : null;
  if (rest.extraBarcodes !== undefined) updatePayload.extra_barcodes = cleanExtraBarcodes(rest.extraBarcodes, rest.barcode ?? null);

  // Tarix uchun: o'zgarishdan oldingi qiymatlar.
  const { data: before } = await supabase.from('products').select('*').eq('id', productId).single();

  const { data, error } = await supabase
    .from('products')
    .update(updatePayload)
    .eq('id', productId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Tannarx o'zgarsa — hali sotilmagan partiyalar ham yangi tannarxda (eski tannarx hech qayerda qolmaydi)
  if (updatePayload.cost_price !== undefined && Number((before as any)?.cost_price) !== Number(updatePayload.cost_price) && actor.tenantId) {
    try {
      const { createAdminClient } = await import('@/lib/supabase/admin');
      await createAdminClient(actor.tenantId)
        .from('stock_batches')
        .update({ cost_price: updatePayload.cost_price })
        .eq('product_id', productId)
        .gt('remaining_quantity', 0);
    } catch {
      /* partiyalar yangilanmasa ham mahsulot tannarxi saqlangan */
    }
  }

  // Mahsulot tarixi: nima o'zgargan bo'lsa (eski → yangi) yoziladi.
  try {
    const changes: Record<string, { old: unknown; new: unknown }> = {};
    for (const [k, v] of Object.entries(updatePayload)) {
      const o = (before as any)?.[k];
      if (JSON.stringify(o ?? null) !== JSON.stringify(v ?? null)) changes[k] = { old: o ?? null, new: v ?? null };
    }
    if (Object.keys(changes).length) {
      await supabase.from('audit_logs').insert({
        table_name: 'products',
        record_id: productId,
        action: 'update',
        old_data: null,
        new_data: changes,
        user_id: actor.id,
      });
    }
  } catch {
    /* tarix yozilmasa ham asosiy saqlash bajarilgan */
  }

  if (rest.minQuantity !== undefined) {
    // Hozircha loyihada 1 ta markaziy ombor — barcha mavjud
    // warehouse_stock qatorlariga bir xil min_quantity qo'llaniladi.
    await supabase
      .from('warehouse_stock')
      .update({ min_quantity: rest.minQuantity })
      .eq('product_id', productId);
  }

  revalidatePath('/products');
  revalidatePath(`/products/${productId}`);
  return data;
}

/**
 * Mahsulotni ARXIVLAYDI (soft delete — deleted_at o'rnatiladi).
 *
 * ⚠️ MUHIM CHEKLOV: 007_rls.sql'dagi "products_delete" policy hozircha
 * admin uchun HAQIQIY SQL DELETE'ga ham ruxsat beradi. Ushbu action
 * ATAYLAB faqat UPDATE (soft delete) ishlatadi va hech qachon
 * `.delete()` chaqirmaydi — lekin agar kimdir to'g'ridan-to'g'ri
 * Supabase client orqali DELETE yuborsa, DB buni hozircha bloklamaydi.
 * TAVSIYA: keyingi SQL patch'da "products_delete" policyni olib
 * tashlab, faqat shu soft-delete yo'lini qoldirish kerak.
 */
export async function archiveProductAction(productId: string) {
  await requireOwner();
  const supabase = await createClient();

  const now = new Date().toISOString();
  const { error } = await supabase
    .from('products')
    .update({ deleted_at: now, is_active: false })
    .eq('id', productId);

  if (error) throw new Error(error.message);

  // Variantli mahsulot arxivlansa — uning variantlari ham arxivga tushadi
  // (aks holda kassa qidiruvida «N ta variant» bo'lib chiqib turardi)
  const { error: childErr } = await supabase
    .from('products')
    .update({ deleted_at: now, is_active: false })
    .eq('parent_id', productId)
    .is('deleted_at', null);
  if (childErr) throw new Error(childErr.message);

  revalidatePath('/products');
  revalidatePath('/pos');
}

export async function restoreProductAction(productId: string) {
  await requireOwner();
  const supabase = await createClient();

  const { data: arch } = await supabase.from('products').select('deleted_at').eq('id', productId).maybeSingle();
  const { error } = await supabase
    .from('products')
    .update({ deleted_at: null, is_active: true })
    .eq('id', productId);

  if (error) throw new Error(error.message);

  // Variantlar ham tiklanadi — faqat ota mahsulot bilan birga arxivlanganlari
  if (arch?.deleted_at) {
    await supabase
      .from('products')
      .update({ deleted_at: null, is_active: true })
      .eq('parent_id', productId)
      .eq('deleted_at', arch.deleted_at);
  }

  revalidatePath('/products');
  revalidatePath('/pos');
}

/**
 * Kanal bo'yicha narx belgilash (do'kon / API uchun alohida
 * narx). Bu jadval (`product_channel_prices`) guard trigger bilan
 * himoyalanmagan — bevosita admin/menejer UPDATE qila oladi (chunki
 * "asosiy narx" emas, kanal-maxsus override).
 */
export async function setChannelPriceAction(input: {
  productId: string;
  channel: 'offline' | 'api';
  price: number;
}) {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { error } = await supabase
    .from('product_channel_prices')
    .upsert(
      { product_id: input.productId, channel: input.channel, price: input.price },
      { onConflict: 'product_id,channel' }
    );

  if (error) throw new Error(error.message);

  revalidatePath('/products');
  revalidatePath(`/products/${input.productId}`);
}

// =====================================================================
// NARX TASDIQLASH OQIMI (Price Change Approval)
// RISK MATRIX: barchasi 🟢 Past — DB darajasida require_admin() bilan
// qo'shimcha himoyalangan. Shunga qaramay, ilova darajasida ham aniq
// requireRole qo'yilgan (ikki qatlamli himoya tamoyili).
// =====================================================================

/**
 * Menejer (yoki admin) narx o'zgartirish so'rovini yuboradi.
 * DIQQAT: `request_price_change()` RPC SECURITY INVOKER — ya'ni bu
 * chaqiruv chaqiruvchining O'Z RLS huquqidan foydalanadi
 * (price_change_requests uchun INSERT policy 007-da mavjud).
 */
export async function requestPriceChangeAction(input: {
  productId: string;
  newPrice: number;
  reason: string;
}) {
  const user = await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('request_price_change', {
    p_product_id: input.productId,
    p_new_price: input.newPrice,
    p_reason: input.reason,
    p_requested_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/products');
  return data;
}

export async function approvePriceChangeAction(requestId: string) {
  const user = await requireOwner();
  const supabase = await createClient();

  const { error } = await supabase.rpc('approve_price_change', {
    p_request_id: requestId,
    p_approved_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/products');
}

export async function rejectPriceChangeAction(requestId: string, reason?: string) {
  const user = await requireRole(['admin']);
  const supabase = await createClient();

  const { error } = await supabase.rpc('reject_price_change', {
    p_request_id: requestId,
    p_rejected_by: user.id,
    p_reason: reason ?? null,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/products');
}

/**
 * Admin uchun tezkor narx o'zgartirish — tasdiqlash oqimisiz.
 */
export async function adminSetPriceAction(input: {
  productId: string;
  newPrice: number;
  reason?: string;
}) {
  const user = await requireOwner();
  const supabase = await createClient();

  const { error } = await supabase.rpc('admin_set_price', {
    p_product_id: input.productId,
    p_new_price: input.newPrice,
    p_admin_id: user.id,
    p_reason: input.reason ?? null,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/products');
}

export async function listPendingPriceRequestsAction() {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('price_change_requests')
    .select('*, products(sku, name_i18n)')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// KATEGORIYA / BREND (o'qish — hammaga; yozish — admin/menejer)
// =====================================================================

export async function createCategoryAction(input: { name: string; parentId?: string }) {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('categories')
    .insert({ name: input.name, parent_id: input.parentId ?? null })
    .select()
    .single();

  if (error) throw new Error(error.message);

  revalidatePath('/products/categories');
  return data;
}

export async function createBrandAction(name: string) {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();

  const { data, error } = await supabase.from('brands').insert({ name }).select().single();

  if (error) {
    // Shu nomli brend arxivda bo'lsa — qayta tiklanadi
    const { data: old } = await supabase.from('brands').select('id, name').eq('name', name).not('deleted_at', 'is', null).maybeSingle();
    if (old) {
      await supabase.from('brands').update({ deleted_at: null }).eq('id', old.id);
      return old;
    }
    throw new Error(error.message);
  }

  revalidatePath('/products/brands');
  return data;
}

// ---- Brend / kategoriyani arxivlash, tiklash, o'chirish ----
type TaxKind = 'brand' | 'category';
const TAX_TABLE = { brand: 'brands', category: 'categories' } as const;
const TAX_FK = { brand: 'brand_id', category: 'category_id' } as const;

/** Arxivlash: tanlash ro'yxatidan yashiriladi, mahsulotlardagi bog'lanish saqlanadi. */
export async function archiveTaxonomyAction(kind: TaxKind, id: string) {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();
  const { error } = await supabase.from(TAX_TABLE[kind]).update({ deleted_at: new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath('/products');
  return { ok: true as const };
}

export async function restoreTaxonomyAction(kind: TaxKind, id: string) {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();
  const { data, error } = await supabase.from(TAX_TABLE[kind]).update({ deleted_at: null }).eq('id', id).select('id, name').single();
  if (error) return { ok: false as const, error: error.message };
  revalidatePath('/products');
  return { ok: true as const, item: data as { id: string; name: string } };
}

export async function listArchivedTaxonomyAction(kind: TaxKind) {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();
  const { data } = await supabase.from(TAX_TABLE[kind]).select('id, name').not('deleted_at', 'is', null).order('name');
  return (data ?? []) as { id: string; name: string }[];
}

/** Butunlay o'chirish — faqat hech bir mahsulotda ishlatilmagan bo'lsa (aks holda arxivlash taklif qilinadi). */
export async function deleteTaxonomyAction(kind: TaxKind, id: string) {
  const user = await requireRole(['admin', 'menejer']);
  if (user.role !== 'admin') return { ok: false as const, error: "O'chirish faqat admin uchun. Arxivlashingiz mumkin." };
  const supabase = await createClient();
  const { count } = await supabase.from('products').select('id', { count: 'exact', head: true }).eq(TAX_FK[kind], id);
  if (count && count > 0) return { ok: false as const, inUse: count, error: `${count} ta mahsulotda ishlatilgan — o'chirib bo'lmaydi. Arxivlang: ro'yxatdan yo'qoladi, mahsulotlarda qoladi.` };
  if (kind === 'category') {
    const { count: kids } = await supabase.from('categories').select('id', { count: 'exact', head: true }).eq('parent_id', id);
    if (kids && kids > 0) return { ok: false as const, error: "Ichida pastki turkumlar bor — avval ularni o'chiring yoki arxivlang." };
  }
  const { error } = await supabase.from(TAX_TABLE[kind]).delete().eq('id', id);
  if (error) return { ok: false as const, error: /foreign key|violates/i.test(error.message) ? "Boshqa joyda ishlatilgan — o'chirib bo'lmaydi. Arxivlang." : error.message };
  revalidatePath('/products');
  return { ok: true as const };
}

/**
 * Ro'yxat/qidiruv — barcha rollarga ochiq (RLS "products_select"
 * `auth.role() = 'authenticated'` — shuning uchun bu yerda faqat
 * requireAuth() yetarli, requireRole() shart emas).
 */
export async function listProductsAction(searchTerm?: string) {
  await requireAuth();
  const supabase = await createClient();

  // Server bir so'rovda ko'pi bilan 1000 qator beradi — katta katalog sahifalab to'liq olinadi
  const PAGE = 1000;
  const all: any[] = [];
  for (let from = 0; from < 50_000; from += PAGE) {
    let query = supabase
      .from('products')
      .select('*, categories(name), brands(name)')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (searchTerm) {
      for (const f of tokenOrFilters(sanitizeSearchTerm(searchTerm), ['sku', 'barcode', 'name_i18n->>uz'])) query = query.or(f);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return all;
}

export async function getProductByIdAction(productId: string) {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('products')
    .select('*, categories(id, name), brands(id, name)')
    .eq('id', productId)
    .single();

  if (error) throw new Error('Mahsulot topilmadi');
  return data;
}

export async function listCategoriesAction() {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('categories')
    .select('id, name')
    .is('deleted_at', null)
    .order('name');

  if (error) throw new Error(error.message);
  return data;
}

export async function listBrandsAction() {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('brands')
    .select('id, name')
    .is('deleted_at', null)
    .order('name');

  if (error) throw new Error(error.message);
  return data;
}

const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};

/** Mahsulot nomidan SKU yasaydi: nomdagi so'zlarning bosh harflari + 5 ta raqam,
 * masalan "Medicube deodorant rose" → "MDR-48213". Bazada band bo'lmaganini tekshiradi. */
export async function generateSkuFromNameAction(name: string) {
  await requireAuth();
  const latin = name
    .toLowerCase()
    .split('')
    .map((ch) => (ch in CYR ? CYR[ch] : ch))
    .join('');
  const words = latin.match(/[a-z]+/g) ?? [];
  let prefix =
    words.length >= 2 ? words.slice(0, 3).map((w) => w[0]).join('') : (words[0] ?? '').slice(0, 3);
  prefix = prefix.toUpperCase().padEnd(3, 'X');

  const supabase = await createClient();
  for (let i = 0; i < 8; i++) {
    const sku = `${prefix}-${Math.floor(10000 + Math.random() * 90000)}`;
    const { data } = await supabase.from('products').select('id').eq('sku', sku).maybeSingle();
    if (!data) return sku;
  }
  return `${prefix}-${Date.now().toString().slice(-7)}`;
}

/** Shtrix-kodi yo'q mahsulot uchun ichki EAN-13 yaratadi ("2" bilan boshlanadi —
 * do'kon ichki kodlari uchun ajratilgan diapazon), nazorat raqami bilan.
 * Skaner va yorliq printerlari uni oddiy EAN-13 kabi o'qiydi. Band emasligi tekshiriladi. */
export async function generateBarcodeAction() {
  await requireAuth();
  const supabase = await createClient();
  const ean13 = (body12: string) => {
    const sum = body12.split('').reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
    return body12 + String((10 - (sum % 10)) % 10);
  };
  for (let i = 0; i < 10; i++) {
    let body = '20';
    for (let k = 0; k < 10; k++) body += Math.floor(Math.random() * 10);
    const code = ean13(body);
    const { data } = await supabase.from('products').select('id').or(barcodeFilter(code)).limit(1).maybeSingle();
    if (!data) return code;
  }
  throw new Error("Shtrix-kod yaratib bo'lmadi, qayta urinib ko'ring");
}

/** SKU bo'yicha aniq mahsulot qidirish — defect/return kabi formalarda
 * "mahsulotni topish" oqimi uchun. */
export async function findProductBySkuAction(sku: string) {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('products')
    .select('id, sku, name_i18n, cost_price')
    .eq('sku', sku)
    .is('deleted_at', null)
    .eq('is_variant_parent', false)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

/** Berilgan shtrix-kod bo'yicha (agar mavjud bo'lsa) mahsulotni topadi —
 * yangi mahsulot yaratishdan oldin dublikatni ogohlantirish uchun
 * ishlatiladi (barcode ustunida DB darajasida UNIQUE cheklov yo'q,
 * shuning uchun bu faqat maslahat xarakteridagi tekshiruv). */
/** PostgREST filtri: asosiy yoki qo'shimcha shtrix-kodlardan biri mos kelsa */
function barcodeFilter(code: string) {
  const c = String(code).replace(/[^\w.\-]/g, '');
  return `barcode.eq.${c},extra_barcodes.cs.{${c}}`;
}

export async function findProductByBarcodeAction(barcode: string) {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('products')
    .select('id, sku, name_i18n')
    .or(barcodeFilter(barcode))
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

/**
 * ⚠️ UI-REDIZAYN UCHUN QO'SHILGAN YAGONA YANGI FUNKSIYA (Products KPI
 * karta — "Arxivlangan" ko'rsatkichi uchun). Mavjud funksiyalarning
 * HECH BIRI o'zgartirilmadi — bu FAQAT-O'QISH, mavjud
 * `archiveProductAction()`/`restoreProductAction()` bilan bir xil
 * "deleted_at" maydonini hisoblaydi, hech qanday yangi biznes qoida
 * kiritmaydi.
 */
export async function getArchivedProductsCountAction(): Promise<number> {
  const me = await getCurrentUser();
  // Arxiv (o'chirilgan mahsulotlar) faqat tannarxni ko'ra oladigan xodimlarga ko'rinadi
  if (!me || !me.canSeeCost) return 0;
  const supabase = await createClient();

  const { count, error } = await supabase
    .from('products')
    .select('*', { count: 'exact', head: true })
    .not('deleted_at', 'is', null);

  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** ✅ YANGI: arxivlangan mahsulotlarning TO'LIQ ro'yxati — avvalgi
 * funksiya faqat SONINI qaytarardi. "Tiklash" tugmasi ishlashi uchun
 * ro'yxatning o'zi kerak — u hozirgacha hech qayerda ko'rsatilmagan
 * edi, shuning uchun arxivlangan mahsulotni QAYTARIB BO'LMAS edi. */
export async function listArchivedProductsAction() {
  const me = await getCurrentUser();
  // Arxiv (o'chirilgan mahsulotlar) faqat tannarxni ko'ra oladigan xodimlarga ko'rinadi
  if (!me || !me.canSeeCost) return [];
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('products')
    .select('*, categories(name), brands(name)')
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// VARIANTLAR (rang × o'lcham × ...): asosiy (ota) mahsulot + har bir
// kombinatsiya alohida sotiladigan mahsulot (o'z SKU, shtrix-kod, narx,
// qoldiq). Kassa, ombor va hisobotlar variantlar bilan oddiy mahsulot
// kabi ishlaydi.
// =====================================================================

type VariantInput = {
  attributes: Record<string, string>;
  sku?: string;
  barcode?: string;
  salePrice: number;
  costPrice: number;
  quantity?: number;
};

export async function createProductWithVariantsAction(input: {
  base: Omit<CreateProductInput, 'minQuantity' | 'warehouseId' | 'barcode'>;
  options: { name: string; values: string[] }[];
  variants: VariantInput[];
  warehouseId?: string;
}): Promise<{ id?: string; error?: string; created?: number }> {
  const user = await requireRole(['admin', 'menejer']);
  try {
    await (await import('@/lib/tenant/limits')).assertTenantWritable();
  } catch (e) {
    return { error: (e as Error).message };
  }
  const supabase = await createClient();
  if (!input.variants.length) return { error: 'Kamida bitta variant kerak' };
  if (input.variants.length > 300) return { error: "Variantlar soni juda ko'p (300 tagacha)" };

  const baseName = input.base.nameI18n.uz;
  const { data: parent, error } = await supabase
    .from('products')
    .insert({
      sku: input.base.sku?.trim() || generateSku(),
      name_i18n: input.base.nameI18n,
      description_i18n: input.base.descriptionI18n ?? {},
      category_id: input.base.categoryId ?? null,
      brand_id: input.base.brandId ?? null,
      unit: input.base.unit ?? 'dona',
      cost_price: input.base.costPrice,
      sale_price: input.base.salePrice,
      wholesale_price: input.base.wholesalePrice ?? 0,
      primary_supplier_id: input.base.primarySupplierId ?? null,
      is_variant_parent: true,
      variant_options: input.options.filter((o) => o.name.trim() && o.values.length),
    })
    .select('id')
    .single();
  if (error || !parent) return { error: error?.message ?? 'Mahsulot yaratilmadi' };

  if (input.warehouseId) await assertOwnWarehouse(supabase, user, input.warehouseId);

  let created = 0;
  const problems: string[] = [];
  for (const v of input.variants) {
    const label = Object.values(v.attributes).join(' / ');
    const insertChild = (sku: string) =>
      supabase
      .from('products')
      .insert({
        sku,
        barcode: v.barcode?.trim() || null,
        name_i18n: { uz: `${baseName} / ${label}` },
        description_i18n: {},
        category_id: input.base.categoryId ?? null,
        brand_id: input.base.brandId ?? null,
        unit: input.base.unit ?? 'dona',
        cost_price: v.costPrice,
        sale_price: v.salePrice,
        wholesale_price: input.base.wholesalePrice ?? 0,
        primary_supplier_id: input.base.primarySupplierId ?? null,
        parent_id: parent.id,
        variant_attributes: v.attributes,
      })
      .select('id')
      .single();
    let { data: child, error: cErr } = await insertChild(v.sku?.trim() || generateSku());
    // SKU band bo'lsa — yangi SKU bilan qayta urinamiz (variant baribir yaratilsin)
    if (cErr && cErr.code === '23505' && /sku/i.test(cErr.message + (cErr.details ?? ''))) {
      ({ data: child, error: cErr } = await insertChild(generateSku()));
    }
    if (cErr || !child) {
      const dupBarcode = cErr?.code === '23505' && /barcode/i.test(cErr.message + (cErr.details ?? ''));
      problems.push(`${label}: ${dupBarcode ? 'bu shtrix-kod boshqa mahsulotda bor' : cErr?.message ?? 'xato'}`);
      continue;
    }
    created++;
    if (v.quantity && v.quantity > 0 && input.warehouseId) {
      const { error: sErr } = await supabase.rpc('receive_stock_batch', {
        p_product_id: child.id,
        p_warehouse_id: input.warehouseId,
        p_quantity: v.quantity,
        p_cost_price: v.costPrice,
        p_created_by: user.id,
      });
      if (sErr) problems.push(`${label} (qoldiq): ${sErr.message}`);
    }
  }

  revalidatePath('/products');
  revalidatePath('/warehouse/stock');
  return { id: parent.id, created, error: problems.length ? problems.slice(0, 3).join('; ') : undefined };
}

/** Asosiy mahsulotning variantlari (qoldig'i bilan). */
export async function listVariantsAction(parentId: string) {
  await requireAuth();
  const supabase = await createClient();
  const { data } = await supabase
    .from('products')
    .select('id, sku, barcode, name_i18n, sale_price, cost_price, variant_attributes, is_active, warehouse_stock(total_quantity)')
    .eq('parent_id', parentId)
    .is('deleted_at', null)
    .order('created_at');
  return ((data ?? []) as any[]).map((p) => ({
    id: p.id as string,
    sku: p.sku as string,
    barcode: (p.barcode as string) ?? null,
    salePrice: Number(p.sale_price),
    attributes: (p.variant_attributes ?? {}) as Record<string, string>,
    isActive: p.is_active !== false,
    stock: ((p.warehouse_stock ?? []) as any[]).reduce((s, w) => s + Number(w.total_quantity || 0), 0),
  }));
}

/** Mavjud asosiy mahsulotga yangi variant qo'shish. */
export async function addVariantAction(input: {
  parentId: string;
  attributes: Record<string, string>;
  sku?: string;
  barcode?: string;
  salePrice: number;
}): Promise<{ error?: string }> {
  await requireRole(['admin', 'menejer']);
  const supabase = await createClient();
  const { data: parent } = await supabase.from('products').select('*').eq('id', input.parentId).single();
  if (!parent?.is_variant_parent) return { error: 'Asosiy mahsulot topilmadi' };
  const label = Object.values(input.attributes).filter(Boolean).join(' / ');
  if (!label) return { error: 'Xususiyatlarni kiriting' };
  const { error } = await supabase.from('products').insert({
    sku: input.sku?.trim() || generateSku(),
    barcode: input.barcode?.trim() || null,
    name_i18n: { uz: `${parent.name_i18n?.uz ?? ''} / ${label}` },
    description_i18n: {},
    category_id: parent.category_id,
    brand_id: parent.brand_id,
    unit: parent.unit,
    cost_price: parent.cost_price,
    sale_price: input.salePrice,
    wholesale_price: parent.wholesale_price ?? 0,
    parent_id: parent.id,
    variant_attributes: input.attributes,
  });
  if (error) return { error: error.message };
  revalidatePath(`/products/${parent.id}/edit`);
  revalidatePath('/products');
  return {};
}


export type ProductHistoryEvent = {
  id: string;
  at: string;
  kind: 'receive' | 'sale' | 'return' | 'defect' | 'inventory' | 'transfer' | 'out' | 'price' | 'edit';
  qty: number | null;
  warehouseId: string | null;
  store: string | null;
  orderId: string | null;
  orderNumber: string | null;
  by: string | null;
  detail: Record<string, { old: unknown; new: unknown }> | null;
};

/** Mahsulotning to'liq tarixi: kirim, sotuv, qaytarish, brak, inventarizatsiya,
 *  ko'chirish, narx o'zgarishi va tahrirlashlar. */
export async function getProductHistoryAction(productId: string): Promise<ProductHistoryEvent[]> {
  const viewer = await requireAuth();
  const supabase = await createClient();
  const [mov, prices, edits] = await Promise.all([
    supabase
      .from('stock_movements')
      .select('id, type, reason, quantity, created_at, warehouse_id, related_order_id, created_by')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('product_price_history')
      .select('id, field_changed, old_price, new_price, changed_by, changed_at')
      .eq('product_id', productId)
      .order('changed_at', { ascending: false })
      .limit(200),
    supabase
      .from('audit_logs')
      .select('id, new_data, user_id, created_at')
      .eq('table_name', 'products')
      .eq('record_id', productId)
      .eq('action', 'update')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const ids = new Set<string>();
  (mov.data ?? []).forEach((m: any) => m.created_by && ids.add(m.created_by));
  (prices.data ?? []).forEach((m: any) => m.changed_by && ids.add(m.changed_by));
  (edits.data ?? []).forEach((m: any) => m.user_id && ids.add(m.user_id));
  const names = new Map<string, string>();
  if (ids.size) {
    const { data } = await supabase.from('profiles').select('id, full_name').in('id', [...ids]);
    (data ?? []).forEach((p: any) => names.set(p.id, p.full_name));
  }
  // Ombor nomlari va sotuv raqamlari alohida so'rov bilan (relation nomiga bog'lanmaslik uchun).
  const whIds = [...new Set((mov.data ?? []).map((m: any) => m.warehouse_id).filter(Boolean))] as string[];
  const ordIds = [...new Set((mov.data ?? []).map((m: any) => m.related_order_id).filter(Boolean))] as string[];
  const [whRes, ordRes] = await Promise.all([
    whIds.length ? supabase.from('warehouses').select('id, name').in('id', whIds) : Promise.resolve({ data: [] as any[] }),
    ordIds.length ? supabase.from('orders').select('id, order_number').in('id', ordIds) : Promise.resolve({ data: [] as any[] }),
  ]);
  const whName = new Map(((whRes.data ?? []) as any[]).map((w) => [w.id, w.name as string]));
  const ordNum = new Map(((ordRes.data ?? []) as any[]).map((o) => [o.id, o.order_number as string]));

  const events: ProductHistoryEvent[] = [];
  for (const m of (mov.data ?? []) as any[]) {
    const r = m.reason as string;
    const t = m.type as string;
    const kind: ProductHistoryEvent['kind'] =
      r === 'sotuv' ? 'sale'
      : r === 'qaytarish' ? 'return'
      : r === 'brak' ? 'defect'
      : r === 'inventarizatsiya' ? 'inventory'
      : t === 'transfer_in' || t === 'transfer_out' || r === 'transfer' ? 'transfer'
      : t === 'kirim' ? 'receive'
      : 'out';
    const sign = t === 'kirim' || t === 'transfer_in' ? 1 : -1;
    events.push({
      id: m.id,
      at: m.created_at,
      kind,
      qty: sign * Number(m.quantity),
      warehouseId: m.warehouse_id,
      store: whName.get(m.warehouse_id) ?? null,
      orderId: m.related_order_id ?? null,
      orderNumber: m.related_order_id ? ordNum.get(m.related_order_id) ?? null : null,
      by: names.get(m.created_by) ?? null,
      detail: null,
    });
  }
  for (const p of (prices.data ?? []) as any[]) {
    if (p.field_changed === 'cost_price' && !viewer.canSeeCost) continue;
    events.push({
      id: `p-${p.id}`,
      at: p.changed_at,
      kind: 'price',
      qty: null,
      warehouseId: null,
      store: null,
      orderId: null,
      orderNumber: null,
      by: names.get(p.changed_by) ?? null,
      detail: { [p.field_changed]: { old: p.old_price, new: p.new_price } },
    });
  }
  for (const e of (edits.data ?? []) as any[]) {
    const detail = { ...((e.new_data ?? {}) as Record<string, { old: unknown; new: unknown }>) };
    if (!viewer.canSeeCost) delete detail.cost_price;
    if (!Object.keys(detail).length) continue;
    events.push({
      id: `e-${e.id}`,
      at: e.created_at,
      kind: 'edit',
      qty: null,
      warehouseId: null,
      store: null,
      orderId: null,
      orderNumber: null,
      by: names.get(e.user_id) ?? null,
      detail,
    });
  }
  return events.sort((a, b) => (a.at < b.at ? 1 : -1));
}

/**
 * ✅ Bir nechta mahsulotga birdaniga «Original» belgisini qo'yish yoki olib tashlash.
 * Faqat tan narxni ko'ra oladigan xodim (yakka mahsulot tahririda ham shunday).
 */
export async function setProductsOriginalAction(productIds: string[], value: boolean) {
  const actor = await requireRole(['admin', 'menejer']);
  if (!actor.canSeeCost) throw new Error("Original belgisini qo'yish uchun ruxsat yo'q");
  const ids = Array.from(new Set(productIds.filter(Boolean))).slice(0, 2000);
  if (!ids.length) return { updated: 0 };
  const supabase = await createClient();
  // Variantli mahsulot tanlansa — uning variantlariga ham (kassada variant sotiladi)
  for (let i = 0; i < ids.length && ids.length < 5000; i += 200) {
    const { data: kids } = await supabase.from('products').select('id').in('parent_id', ids.slice(i, i + 200)).is('deleted_at', null);
    for (const k of (kids ?? []) as { id: string }[]) if (!ids.includes(k.id)) ids.push(k.id);
  }
  let updated = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { data, error } = await supabase.from('products').update({ is_original: value }).in('id', chunk).select('id');
    if (error) throw new Error(error.message);
    updated += data?.length ?? 0;
  }
  revalidatePath('/products');
  revalidatePath('/pos');
  return { updated };
}

