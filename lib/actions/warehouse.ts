'use server';

import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth, requireGlobalAdmin, requireOwner } from '@/lib/auth/require-role';
import { assertOwnWarehouse, getWarehouseIdsForBranch, safeInList } from '@/lib/utils/branch-scope';
import { revalidatePath } from 'next/cache';
import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';

// =====================================================================
// KIRIM / PURCHASE ORDER
// RISK MATRIX: receive_stock_batch, receive_purchase_order — 🔴 YUQORI
// (soxta tannarx/miqdor bilan stock in'ektsiya qilish mumkin).
// Shuning uchun BU YERDA faqat admin/omborchi — operator/kassir/menejer
// HATTO O'QISH huquqiga ega bo'lsa ham (menejer RLS orqali stock_batches
// select qila oladi), YOZISHGA ruxsat yo'q.
// =====================================================================

type ReceiveStockBatchInput = {
  productId: string;
  warehouseId: string;
  quantity: number;
  costPrice: number;
  lotNumber?: string;
  batchNumber?: string;
  manufactureDate?: string;
  expirationDate?: string;
  supplierId?: string;
  /** Yangi tannarx mahsulotning asosiy tannarxi bo'lsinmi (eski tannarx o'rniga, hamma joyda) */
  updateProductCost?: boolean;
};

/**
 * Yangi tannarxni mahsulotga qo'llaydi: products.cost_price va hali sotilmagan partiyalar
 * (stock_batches.remaining_quantity > 0) — hisobot va foyda hamma joyda yangi tannarx bilan.
 * Faqat tannarxni ko'rish huquqi bor xodim uchun.
 */
async function applyNewCost(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: { id: string; tenantId: string | null; canSeeCost: boolean },
  productId: string,
  cost: number
) {
  if (!user.canSeeCost || !user.tenantId || !Number.isFinite(cost) || cost < 0) return false;
  // Mahsulot shu foydalanuvchiga ko'rinadimi (RLS) — begona mahsulotga tegmaslik uchun
  const { data: prod } = await supabase.from('products').select('id, cost_price').eq('id', productId).maybeSingle();
  if (!prod) return false;
  if (Number((prod as any).cost_price) === cost) return false;
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const admin = createAdminClient(user.tenantId);
  const { error } = await admin.from('products').update({ cost_price: cost }).eq('id', productId).eq('tenant_id', user.tenantId);
  if (error) throw new Error(error.message);
  await admin.from('stock_batches').update({ cost_price: cost }).eq('product_id', productId).gt('remaining_quantity', 0);
  try {
    await admin.from('audit_logs').insert({
      table_name: 'products',
      record_id: productId,
      action: 'update',
      old_data: null,
      new_data: { cost_price: { old: (prod as any).cost_price ?? null, new: cost } },
      user_id: user.id,
    });
  } catch {
    /* tarix yozilmasa ham tannarx yangilangan */
  }
  return true;
}

/** Qo'lda (Purchase Order'siz) ombor kirimi — masalan qoldiqni tuzatish uchun. */
export async function receiveStockBatchAction(input: ReceiveStockBatchInput) {
  await (await import('@/lib/tenant/limits')).assertTenantWritable();
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();
  await assertOwnWarehouse(supabase, user, input.warehouseId);

  const { data, error } = await supabase.rpc('receive_stock_batch', {
    p_product_id: input.productId,
    p_warehouse_id: input.warehouseId,
    p_quantity: input.quantity,
    p_cost_price: input.costPrice,
    p_lot_number: input.lotNumber ?? null,
    p_batch_number: input.batchNumber ?? null,
    p_manufacture_date: input.manufactureDate ?? null,
    p_expiration_date: input.expirationDate ?? null,
    p_supplier_id: input.supplierId ?? null,
    p_created_by: user.id,
  });

  if (error) throw new Error(error.message);

  if (input.updateProductCost) await applyNewCost(supabase, user as any, input.productId, input.costPrice);

  revalidatePath('/warehouse/stock');
  revalidatePath('/warehouse/movements');
  revalidatePath('/products');
  revalidatePath(`/products/${input.productId}`);
  return data;
}

/**
 * Mahsulot sahifasidan tezkor kirim: soni + (ixtiyoriy) yangi tannarx.
 * Tannarx berilmasa — mahsulotning hozirgi tannarxi bilan kirim qilinadi.
 */
export async function quickReceiveAction(input: { productId: string; warehouseId?: string; quantity: number; costPrice?: number | null }) {
  await (await import('@/lib/tenant/limits')).assertTenantWritable();
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();
  const qty = Number(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) throw new Error('Kirim soni 0 dan katta bo\'lsin');

  let warehouseId = input.warehouseId;
  if (!warehouseId) {
    let q = supabase.from('warehouses').select('id, name').eq('is_active', true).order('name');
    if (user.branchId !== null) q = q.eq('branch_id', user.branchId);
    const { data: whs } = await q;
    const list = (whs ?? []) as { id: string; name: string }[];
    warehouseId = (list.find((w) => w.name === 'Markaziy ombor') ?? list[0])?.id;
  }
  if (!warehouseId) throw new Error('Ombor topilmadi');
  await assertOwnWarehouse(supabase, user, warehouseId);

  const { data: prod } = await supabase.from('products').select('cost_price').eq('id', input.productId).maybeSingle();
  if (!prod) throw new Error('Mahsulot topilmadi');
  const newCost = input.costPrice != null && Number.isFinite(Number(input.costPrice)) && user.canSeeCost ? Number(input.costPrice) : null;
  const cost = newCost ?? Number((prod as any).cost_price ?? 0);

  const { error } = await supabase.rpc('receive_stock_batch', {
    p_product_id: input.productId,
    p_warehouse_id: warehouseId,
    p_quantity: qty,
    p_cost_price: cost,
    p_lot_number: null,
    p_batch_number: null,
    p_manufacture_date: null,
    p_expiration_date: null,
    p_supplier_id: null,
    p_created_by: user.id,
  });
  if (error) throw new Error(error.message);
  const costChanged = newCost != null ? await applyNewCost(supabase, user as any, input.productId, newCost) : false;

  revalidatePath('/warehouse/stock');
  revalidatePath('/products');
  revalidatePath(`/products/${input.productId}`);
  return { ok: true, costChanged };
}

/** Mahsulot sahifasidan chiqarib yuborish: brak yoki noto'g'ri yozilgan son. Bosh admin va ruxsat berilgan xodimlar. */
export async function writeOffStockAction(input: {
  productId: string;
  warehouseId?: string;
  quantity: number;
  kind: 'brak' | 'wrong' | 'other';
  note?: string;
}) {
  await (await import('@/lib/tenant/limits')).assertTenantWritable();
  const user = await requireAuth();
  if (!user.canWriteOff) throw new Error("Chiqarib yuborish huquqingiz yo'q — bosh administratorga murojaat qiling");
  const supabase = await createClient();
  const qty = Number(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) throw new Error("Son 0 dan katta bo'lsin");
  const kind = ['brak', 'wrong', 'other'].includes(input.kind) ? input.kind : 'other';

  let warehouseId = input.warehouseId;
  if (!warehouseId) {
    // Qoldig'i eng ko'p bo'lgan ombordan
    const { data: rows } = await supabase
      .from('warehouse_stock')
      .select('warehouse_id, total_quantity')
      .eq('product_id', input.productId)
      .gt('total_quantity', 0)
      .order('total_quantity', { ascending: false })
      .limit(1);
    warehouseId = (rows as any[] | null)?.[0]?.warehouse_id;
  }
  if (!warehouseId) throw new Error("Bu mahsulotning qoldig'i yo'q");
  await assertOwnWarehouse(supabase, user, warehouseId);

  const { error } = await supabase.rpc('write_off_stock', {
    p_product_id: input.productId,
    p_warehouse_id: warehouseId,
    p_quantity: qty,
    p_kind: kind,
    p_note: input.note?.trim().slice(0, 300) || null,
  });
  if (error) {
    if (/yetarli qoldiq/i.test(error.message)) throw new Error("Omborda buncha qoldiq yo'q");
    throw new Error(error.message);
  }

  revalidatePath('/warehouse/stock');
  revalidatePath('/products');
  revalidatePath(`/products/${input.productId}`);
  if (kind === 'brak') revalidatePath('/defects');
  return { ok: true };
}

type CreatePurchaseOrderInput = {
  supplierId: string;
  warehouseId: string;
  expectedDate?: string;
  items: Array<{
    productId: string;
    quantity: number;
    unitCost: number;
    lotNumber?: string;
    batchNumber?: string;
    manufactureDate?: string;
    expirationDate?: string;
  }>;
};

/**
 * Yangi Purchase Order yaratadi (draft/pending holatida).
 *
 * RISK MATRIX: create_purchase_order — 🟢 Past (008-patch orqali RPC
 * ICHIDA require role tekshiruvi bor: admin/omborchi).
 *
 * ✅ REFAKTOR (talab #4): endi bu action FAQAT RPC chaqiradi — avvalgi
 * ikki-bosqichli INSERT + compensating DELETE (TOCTOU'ga qisman ochiq
 * va to'liq atomik bo'lmagan) yechim olib tashlandi. Butun jarayon
 * (`purchase_orders` + barcha `purchase_order_items`) endi BITTA
 * PostgreSQL funksiya chaqiruvi ichida — agar biror item xato bersa,
 * PostgreSQL BUTUN operatsiyani (shu jumladan `purchase_orders`
 * qatorini ham) avtomatik ROLLBACK qiladi. Server Action'da endi
 * hech qanday compensating logika, hech qanday qo'lda ikkinchi so'rov
 * yo'q — faqat RPC chaqiruvi.
 */
export async function createPurchaseOrderAction(input: CreatePurchaseOrderInput) {
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();
  await assertOwnWarehouse(supabase, user, input.warehouseId);

  const { data: purchaseOrderId, error } = await supabase.rpc('create_purchase_order', {
    p_supplier_id: input.supplierId,
    p_warehouse_id: input.warehouseId,
    p_items: input.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_cost: item.unitCost,
      lot_number: item.lotNumber ?? null,
      batch_number: item.batchNumber ?? null,
      manufacture_date: item.manufactureDate ?? null,
      expiration_date: item.expirationDate ?? null,
    })),
    p_expected_date: input.expectedDate ?? null,
    p_created_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/suppliers/purchase-orders');
  return { id: purchaseOrderId };
}

/** RISK MATRIX: receive_purchase_order — 🔴 YUQORI. Faqat admin/omborchi. */
export async function receivePurchaseOrderAction(purchaseOrderId: string) {
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();

  if (user.branchId !== null) {
    const { data: po } = await supabase
      .from('purchase_orders')
      .select('warehouse_id')
      .eq('id', purchaseOrderId)
      .single();
    if (po?.warehouse_id) await assertOwnWarehouse(supabase, user, po.warehouse_id);
  }

  const { error } = await supabase.rpc('receive_purchase_order', {
    p_purchase_order_id: purchaseOrderId,
    p_received_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/suppliers/purchase-orders');
  revalidatePath('/warehouse/stock');
}

export async function cancelPurchaseOrderAction(purchaseOrderId: string) {
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();

  if (user.branchId !== null) {
    const { data: po } = await supabase
      .from('purchase_orders')
      .select('warehouse_id')
      .eq('id', purchaseOrderId)
      .single();
    if (po?.warehouse_id) await assertOwnWarehouse(supabase, user, po.warehouse_id);
  }

  const { error } = await supabase.rpc('cancel_purchase_order', {
    p_po_id: purchaseOrderId,
    p_cancelled_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/suppliers/purchase-orders');
}

// =====================================================================
// BRAK / QAYTARISH
// =====================================================================

/** RISK MATRIX: process_defect — 🔴 YUQORI (stock+moliyaviy ta'sir). */
export async function processDefectAction(input: {
  productId: string;
  warehouseId: string;
  quantity: number;
  reason: string;
  serialNumber?: string;
}) {
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();
  await assertOwnWarehouse(supabase, user, input.warehouseId);

  const { data, error } = await supabase.rpc('process_defect', {
    p_product_id: input.productId,
    p_warehouse_id: input.warehouseId,
    p_quantity: input.quantity,
    p_reason: input.reason,
    p_found_by: user.id,
    p_serial_number: input.serialNumber ?? null,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/warehouse/stock');
  revalidatePath('/defects');
  return data;
}

/**
 * RISK MATRIX: process_return — 🔴 YUQORI. Kassir ham chaqira oladi
 * (masalan POS'da mijoz mahsulotni qaytarganda), shuning uchun ro'yxat
 * kengroq — lekin operator/omborchi'dan tashqari (omborchi qaytarishni
 * emas, faqat brakni ko'radi/boshqaradi — biznes ajratmasi shunday).
 */
export async function processReturnAction(input: {
  orderItemId: string;
  quantity: number;
  reason: string;
  isResellable: boolean;
  refundAmount?: number;
  refundPaymentType?: string;
  serialNumber?: string;
}) {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'operator']);
  const supabase = await createClient();

  if (user.branchId !== null) {
    const { data: item } = await supabase
      .from('order_items')
      .select('orders(warehouse_id)')
      .eq('id', input.orderItemId)
      .single();
    const warehouseId = (item as any)?.orders?.warehouse_id ?? null;
    if (warehouseId) await assertOwnWarehouse(supabase, user, warehouseId);
  }

  const { data, error } = await supabase.rpc('process_return', {
    p_order_item_id: input.orderItemId,
    p_quantity: input.quantity,
    p_reason: input.reason,
    p_is_resellable: input.isResellable,
    p_refund_amount: input.refundAmount ?? 0,
    p_refund_payment_type: input.refundPaymentType ?? 'naqd',
    p_processed_by: user.id,
    p_serial_number: input.serialNumber ?? null,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/warehouse/stock');
  revalidatePath('/returns');
  return data;
}

/**
 * Qaytarish formasi uchun: xato bo'lsa — tashlamasdan aniq matn bilan qaytaradi
 * (production'da tashlangan xato matni yashiriladi va kassir sababni ko'rmaydi).
 */
export async function submitReturnAction(input: Parameters<typeof processReturnAction>[0]): Promise<{ ok: true; id: string | null } | { error: string }> {
  try {
    const id = await processReturnAction(input);
    return { ok: true, id: (id as string | null) ?? null };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/NEXT_REDIRECT/.test(msg)) throw e;
    console.error('[return] failed', input.orderItemId, msg);
    return { error: msg || 'Qaytarishda xatolik' };
  }
}

// =====================================================================
// INVENTARIZATSIYA
// RISK MATRIX: close_inventory_count — 🔴 YUQORI (stockni sokin
// tuzatadi). Faqat admin/omborchi.
// =====================================================================

export async function openInventoryCountAction(warehouseId: string) {
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();
  await assertOwnWarehouse(supabase, user, warehouseId);

  const { data, error } = await supabase.rpc('open_inventory_count', {
    p_warehouse_id: warehouseId,
    p_started_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/warehouse/inventory');
  return data;
}

export async function recordInventoryCountItemAction(input: {
  countId: string;
  productId: string;
  countedQuantity: number;
}) {
  const user = await requireRole(['admin', 'omborchi']);
  const supabase = await createClient();

  if (user.branchId !== null) {
    const { data: count } = await supabase
      .from('inventory_counts')
      .select('warehouse_id')
      .eq('id', input.countId)
      .single();
    if (count?.warehouse_id) await assertOwnWarehouse(supabase, user, count.warehouse_id);
  }

  const { error } = await supabase.rpc('record_inventory_count_item', {
    p_count_id: input.countId,
    p_product_id: input.productId,
    p_counted_quantity: input.countedQuantity,
    p_counted_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/warehouse/inventory');
}

export async function closeInventoryCountAction(countId: string) {
  const user = await requireOwner();
  const supabase = await createClient();

  if (user.branchId !== null) {
    const { data: count } = await supabase
      .from('inventory_counts')
      .select('warehouse_id')
      .eq('id', countId)
      .single();
    if (count?.warehouse_id) await assertOwnWarehouse(supabase, user, count.warehouse_id);
  }

  const { error } = await supabase.rpc('close_inventory_count', {
    p_count_id: countId,
    p_closed_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/warehouse/inventory');
  revalidatePath('/warehouse/stock');
}

// =====================================================================
// O'QISH (barcha rollarga ochiq — RLS "wh_stock_select" hamma uchun)
// =====================================================================

export async function getWarehouseStockAction(warehouseId?: string) {
  const user = await requireAuth();
  const supabase = await createClient();

  if (warehouseId) {
    await assertOwnWarehouse(supabase, user, warehouseId);
  }

  let query = supabase
    .from('warehouse_stock')
    .select('*, products(sku, name_i18n, cost_price, category_id, brand_id, categories(name), brands(name))')
    .order('updated_at', { ascending: false });

  if (warehouseId) {
    query = query.eq('warehouse_id', warehouseId);
  } else if (user.branchId !== null) {
    // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi ombor tanlamasa ham,
    // faqat O'Z filiali omborlaridagi qoldiqni ko'radi.
    const ids = await getWarehouseIdsForBranch(supabase, user.branchId);
    query = query.in('warehouse_id', safeInList(ids));
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/** v_low_stock view'i — 007 RLS'da alohida policy yo'q, lekin view
 * underlying warehouse_stock/products RLS'iga bo'ysunadi (barcha
 * authenticated foydalanuvchi o'qiy oladi). */
export async function getLowStockAction() {
  const user = await requireAuth();
  const supabase = await createClient();

  let query = supabase.from('v_low_stock').select('*');
  if (user.branchId !== null) {
    const ids = await getWarehouseIdsForBranch(supabase, user.branchId);
    query = query.in('warehouse_id', safeInList(ids));
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/** Faqat admin/omborchi/menejer — stock_batches sezgir (tannarx bor). */
export async function getExpiringBatchesAction(daysThreshold = 30) {
  const user = await requireRole(['admin', 'omborchi', 'menejer']);
  const supabase = await createClient();

  let query = supabase
    .from('stock_batches')
    .select('*, products(sku, name_i18n), warehouses(name)')
    .not('expiration_date', 'is', null)
    .lte('expiration_date', new Date(Date.now() + daysThreshold * 86400000).toISOString())
    .gt('remaining_quantity', 0)
    .order('expiration_date', { ascending: true });

  if (user.branchId !== null) {
    const ids = await getWarehouseIdsForBranch(supabase, user.branchId);
    query = query.in('warehouse_id', safeInList(ids));
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat o'qish) — har bir mahsulot uchun OXIRGI
// KIRIM sanasini olish, Ombor qoldig'i sahifasida ko'rsatish uchun.
// =====================================================================
export async function getLastReceivedDatesAction() {
  const user = await requireAuth();
  const supabase = await createClient();

  let query = supabase
    .from('stock_batches')
    .select('product_id, received_at, warehouse_id')
    .order('received_at', { ascending: false });

  if (user.branchId !== null) {
    const ids = await getWarehouseIdsForBranch(supabase, user.branchId);
    query = query.in('warehouse_id', safeInList(ids));
  }

  const { data, error } = await query;

  if (error) throw new Error(error.message);

  // Har bir mahsulot uchun ENG OXIRGI sanani olamiz (ro'yxat allaqachon
  // received_at bo'yicha kamayish tartibida, shuning uchun BIRINCHI
  // uchragan qiymat — eng so'nggisi).
  const lastReceivedByProduct: Record<string, string> = {};
  (data ?? []).forEach((row) => {
    if (!lastReceivedByProduct[row.product_id]) {
      lastReceivedByProduct[row.product_id] = row.received_at;
    }
  });

  return lastReceivedByProduct;
}

/** Faol omborlar ro'yxati — forma select'lari uchun (odatda 1 ta
 * markaziy ombor bo'ladi, lekin kelajakda ko'payishi mumkin). */
export async function listWarehousesAction() {
  const user = await requireAuth();
  const supabase = await createClient();

  let query = supabase
    .from('warehouses')
    .select('id, name')
    .eq('is_active', true)
    .order('name');

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi (va uning xodimlari)
  // dropdown'larda (mahsulot yaratish, kirim qilish va h.k.) faqat
  // O'Z filiali omborini ko'radi.
  if (user.branchId !== null) query = query.eq('branch_id', user.branchId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// ✅ YANGI QO'SHILDI — Omborlarni boshqarish (yaratish/tahrirlash/
// to'liq ro'yxat, faol bo'lmaganlari ham). Faqat admin. Mavjud
// `listWarehousesAction()`ga TEGILMADI (u boshqa joylarda dropdown
// uchun ishlatiladi, faqat faol omborlarni qaytaradi).
// =====================================================================

export async function listAllWarehousesAction() {
  await requireGlobalAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('warehouses')
    .select('id, name, is_active, branch_id, branches(name)')
    .order('name');

  if (error) throw new Error(error.message);
  return data;
}

const createWarehouseSchema = z.object({
  name: z.string().min(2, 'nomi kamida 2 belgi bo\'lishi kerak'),
  branchId: z.string().uuid().optional(),
});

export async function createWarehouseAction(input: z.input<typeof createWarehouseSchema>) {
  await requireGlobalAdmin();

  const parsed = createWarehouseSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('warehouses')
    .insert({ name: d.name, branch_id: d.branchId ?? null, is_active: true })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

const updateWarehouseSchema = z.object({
  warehouseId: z.string().uuid(),
  name: z.string().min(2).optional(),
  isActive: z.boolean().optional(),
  // ✅ YANGI: ombor qaysi filialga tegishli ekanligini KEYINCHALIK ham
  // o'zgartirish imkoni — masalan ikkita ombor xato bilan bitta filialga
  // bog'langan bo'lsa, buni to'g'irlash uchun (POS sotuvi filial->ombor
  // orqali aniqlanadi, shuning uchun bitta filialda 2+ ombor bo'lsa,
  // qaysi biridan sotilishi noaniq bo'lib qoladi).
  branchId: z.string().uuid().nullable().optional(),
});

export async function updateWarehouseAction(input: z.input<typeof updateWarehouseSchema>) {
  await requireGlobalAdmin();

  const parsed = updateWarehouseSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { warehouseId, ...rest } = parsed.data;

  const updatePayload: Record<string, unknown> = {};
  if (rest.name !== undefined) updatePayload.name = rest.name;
  if (rest.isActive !== undefined) updatePayload.is_active = rest.isActive;
  if (rest.branchId !== undefined) updatePayload.branch_id = rest.branchId;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('warehouses')
    .update(updatePayload)
    .eq('id', warehouseId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat o'qish, mavjud yozish funksiyalariga
// tegilmagan) — /warehouse/inventory UI sahifasi uchun.
// =====================================================================

/** Barcha inventarizatsiyalar tarixi (ochiq va yopiq) — admin/omborchi/menejer. */
export async function listInventoryCountsAction() {
  const user = await requireRole(['admin', 'omborchi', 'menejer']);
  const supabase = await createClient();

  let query = supabase
    .from('inventory_counts')
    .select('*, warehouses(name), started_profile:profiles!inventory_counts_started_by_fkey(full_name), closed_profile:profiles!inventory_counts_closed_by_fkey(full_name)')
    .order('started_at', { ascending: false });

  if (user.branchId !== null) {
    const ids = await getWarehouseIdsForBranch(supabase, user.branchId);
    query = query.in('warehouse_id', safeInList(ids));
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/** Bitta inventarizatsiyaning barcha item'lari (mahsulot, kutilgan/sanalgan/farq). */
export async function getInventoryCountDetailAction(countId: string) {
  const user = await requireRole(['admin', 'omborchi', 'menejer']);
  const supabase = await createClient();

  const { data: count, error: countError } = await supabase
    .from('inventory_counts')
    .select('*, warehouses(name), started_profile:profiles!inventory_counts_started_by_fkey(full_name)')
    .eq('id', countId)
    .single();
  if (countError) throw new Error(countError.message);
  if (count?.warehouse_id) await assertOwnWarehouse(supabase, user, count.warehouse_id);

  const { data: items, error: itemsError } = await supabase
    .from('inventory_count_items')
    .select('*, products(sku, name_i18n)')
    .eq('inventory_count_id', countId)
    .order('id');
  if (itemsError) throw new Error(itemsError.message);

  return { count, items };
}
