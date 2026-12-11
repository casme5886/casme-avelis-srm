'use server';

import { tokenOrFilters } from '@/lib/search';
import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import {
  processReturnAction as _processReturnAction,
  processDefectAction as _processDefectAction,
} from './warehouse';

// Yozish (mutatsiya) qismi warehouse.ts'da KANONIK implementatsiya
// qilingan — bu yerda faqat qayta eksport (DRY, SRP: har bir amal
// FAQAT bitta joyda "sohib"ga ega).
//
// ⚠️ MUHIM: "use server" faylida `export { x } from 'y'` (re-export)
// SINTAKSISI ISHLATILMAYDI — Next.js build vaqtida buni rad etadi
// ("Only async functions are allowed to be exported in a 'use server'
// file"). Shuning uchun DRY tamoyilini saqlab qolish uchun ANIQ async
// wrapper funksiyalar yoziladi (asl funksiyani chaqiradi, mantiq
// takrorlanmaydi — faqat nomlash/eksport qatlami).
export async function processReturnAction(...args: Parameters<typeof _processReturnAction>) {
  return _processReturnAction(...args);
}

export async function processDefectAction(...args: Parameters<typeof _processDefectAction>) {
  return _processDefectAction(...args);
}

// =====================================================================
// RETURNS / DEFECTS — O'QISH
// =====================================================================

const listReturnsSchema = z.object({
  productId: z.string().uuid().optional(),
  orderId: z.string().uuid().optional(),
  reasonSearch: z.string().optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
});

/**
 * RISK: 🟢 Past — FAQAT O'QISH. RLS "returns_select": admin, menejer,
 * kassir, omborchi.
 *
 * ⚠️ ESLATMA (talab: "return/refund eski paymentlarni o'zgartirmasin"):
 * bu action shunchaki `returns` jadvalini o'qiydi — hech qanday
 * `payments` yozuviga tegmaydi. Refund alohida `refunds` jadvalida
 * (process_refund() RPC orqali, orders.ts'da) — bu ikkalasi ATAYLAB
 * ALOHIDA jadvallar: `returns` — FIZIK mahsulot qaytarilishi,
 * `refunds` — PUL qaytarilishi. Ular bog'liq bo'lishi mumkin, lekin
 * bir xil emas (masalan mahsulot qaytarilib, pul o'rniga bonus
 * berilishi ham mumkin — refund shart emas).
 */
export async function listReturnsAction(filters: z.input<typeof listReturnsSchema> = {}) {
  await requireRole(['admin', 'menejer', 'kassir', 'omborchi']);

  const parsed = listReturnsSchema.safeParse(filters);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('returns')
    .select(
      '*, products(sku, name_i18n), orders(order_number, channel), profiles!returns_processed_by_fkey(full_name)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false });

  if (d.productId) query = query.eq('product_id', d.productId);
  if (d.orderId) query = query.eq('order_id', d.orderId);
  if (d.reasonSearch) for (const f of tokenOrFilters(d.reasonSearch, ['reason'])) query = query.or(f);
  if (d.fromDate) query = query.gte('created_at', d.fromDate);
  if (d.toDate) query = query.lte('created_at', d.toDate);

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    data,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

export async function getReturnByIdAction(returnId: string) {
  await requireRole(['admin', 'menejer', 'kassir', 'omborchi']);

  const parsed = z.string().uuid().safeParse(returnId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('returns')
    .select(
      '*, products(sku, name_i18n, cost_price), orders(order_number, channel, id), order_items(quantity, price)'
    )
    .eq('id', returnId)
    .single();

  if (error) throw new Error('Qaytarish yozuvi topilmadi');
  return data;
}

/**
 * Return yaratish oqimi order_number bo'yicha qidirishdan boshlanadi
 * (order_item_id ni qo'lda bilish shart emas). Faqat `completed` (yoki
 * yaqin) orderlarni qaytarish mantiqan to'g'ri, lekin cheklov
 * process_return() RPC ichida (sotilgan miqdordan oshmaslik) baribir
 * ishlaydi — bu yerda faqat qulaylik uchun order va uning itemlarini
 * qaytaramiz.
 */
export async function findOrderForReturnAction(orderNumber: string) {
  await requireRole(['admin', 'menejer', 'kassir', 'operator']);

  const parsed = z.string().min(1).safeParse(orderNumber);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('orders')
    .select('id, order_number, channel, status, created_at, total_amount, customers(full_name, phone), payments(payment_type, amount), order_items(id, product_id, quantity, price, subtotal, products(sku, barcode, name_i18n))')
    .eq('order_number', orderNumber.toUpperCase())
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  // Har bir item uchun oldin qancha qaytarilganini ham qo'shib beramiz
  // (frontend "sotilgan - qaytarilgan = qaytarish mumkin" hisoblashi uchun)
  const itemIds = data.order_items.map((i: any) => i.id);
  const { data: existingReturns } = await supabase
    .from('returns')
    .select('order_item_id, quantity')
    .in('order_item_id', itemIds.length > 0 ? itemIds : ['00000000-0000-0000-0000-000000000000']);

  const returnedByItem = new Map<string, number>();
  (existingReturns ?? []).forEach((r) => {
    returnedByItem.set(r.order_item_id, (returnedByItem.get(r.order_item_id) ?? 0) + Number(r.quantity));
  });

  return {
    ...data,
    order_items: data.order_items.map((item: any) => ({
      ...item,
      already_returned: returnedByItem.get(item.id) ?? 0,
    })),
  };
}

const listDefectsSchema = z.object({
  productId: z.string().uuid().optional(),
  warehouseId: z.string().uuid().optional(),
  reasonSearch: z.string().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
});

/**
 * RISK: 🟢 Past — FAQAT O'QISH. RLS "defects_select": admin, omborchi,
 * menejer (kassir/operator YO'Q — brak faqat ombor/boshqaruv
 * mas'uliyati).
 *
 * ⚠️ TALAB TASDIG'I ("defect stock_movements orqali ishlasin"): bu
 * o'qish action'i, lekin YOZISH tomoni (`processDefectAction`,
 * warehouse.ts'dan qayta eksport) ichkarida `consume_stock_fifo_fefo()`
 * ni chaqiradi — bu esa HAR DOIM `stock_movements` jadvaliga
 * `reason='brak'` bilan yozadi va `warehouse_stock`ni SHU orqali
 * (hech qachon to'g'ridan-to'g'ri emas) yangilaydi. Demak defect hech
 * qachon stock_movements'ni chetlab o'tmaydi.
 */
export async function listDefectsAction(filters: z.input<typeof listDefectsSchema> = {}) {
  await requireRole(['admin', 'omborchi', 'menejer']);

  const parsed = listDefectsSchema.safeParse(filters);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('defects')
    .select('*, products(sku, name_i18n), profiles!defects_found_by_fkey(full_name)', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (d.productId) query = query.eq('product_id', d.productId);
  if (d.warehouseId) query = query.eq('warehouse_id', d.warehouseId);
  if (d.reasonSearch) for (const f of tokenOrFilters(d.reasonSearch, ['reason'])) query = query.or(f);
  if (d.fromDate) query = query.gte('created_at', d.fromDate);
  if (d.toDate) query = query.lte('created_at', `${d.toDate}T23:59:59.999`);

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    data,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

export async function getDefectByIdAction(defectId: string) {
  await requireRole(['admin', 'omborchi', 'menejer']);

  const parsed = z.string().uuid().safeParse(defectId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('defects')
    .select('*, products(sku, name_i18n, cost_price)')
    .eq('id', defectId)
    .single();

  if (error) throw new Error('Brak yozuvi topilmadi');
  return data;
}

/**
 * Brak uchun tegishli stock_movements yozuvlarini ko'rsatish — talab
 * ("defect stock_movements orqali ishlasin")ni KO'Z BILAN TEKSHIRISH
 * imkonini beradi: bu yerda ko'rsatilgan harakatlar aynan
 * process_defect() -> consume_stock_fifo_fefo() orqali yaratilgan.
 */
export async function getRelatedStockMovementsForDefectAction(productId: string, warehouseId: string) {
  await requireRole(['admin', 'omborchi', 'menejer']);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('stock_movements')
    .select('*')
    .eq('product_id', productId)
    .eq('warehouse_id', warehouseId)
    .eq('reason', 'brak')
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// DELIVERY
// RISK MATRIX: update_delivery_status -> update_order_fulfillment
// zanjiri orqali ishlaydi — 🟡 O'rta (operator uchun DB trigger orqali
// "shipped/delivered"ga o'tish cheklangan, 007-modul).
// =====================================================================

const updateDeliveryStatusSchema = z.object({
  deliveryId: z.string().uuid(),
  newStatus: z.enum(['pending', 'assigned', 'picked_up', 'in_transit', 'delivered', 'returned', 'failed']),
});

export async function updateDeliveryStatusAction(
  input: z.input<typeof updateDeliveryStatusSchema>
) {
  const user = await requireRole(['admin', 'menejer', 'operator']);

  const parsed = updateDeliveryStatusSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.rpc('update_delivery_status', {
    p_delivery_id: parsed.data.deliveryId,
    p_new_status: parsed.data.newStatus,
    p_changed_by: user.id,
  });

  if (error) throw new Error(error.message);

  return;
}

const assignCourierSchema = z.object({
  orderId: z.string().uuid(),
  courierName: z.string().min(1),
  courierPhone: z.string().min(5),
  deliveryFee: z.number().min(0).default(0),
  trackingNumber: z.string().optional(),
});

/**
 * RISK: 🟢 Past — RPC yo'q, oddiy jadval upsert (`deliveries`).
 * RLS "deliveries_write"/"deliveries_update": admin, menejer, operator.
 *
 * ✅ 010-patchdan keyin: `deliveries.order_id` UNIQUE constraint
 * tufayli endi to'g'ridan-to'g'ri `.upsert(..., { onConflict: 'order_id' })`
 * ishlatiladi — avvalgi "tekshir-keyin-yoz" ikki bosqichli mantiq
 * (TOCTOU race-condition'ga ochiq edi) ENDI KERAK EMAS.
 */
export async function assignCourierAction(input: z.input<typeof assignCourierSchema>) {
  await requireRole(['admin', 'menejer', 'operator']);

  const parsed = assignCourierSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('deliveries')
    .upsert(
      {
        order_id: d.orderId,
        courier_name: d.courierName,
        courier_phone: d.courierPhone,
        delivery_fee: d.deliveryFee,
        tracking_number: d.trackingNumber ?? null,
        status: 'assigned',
      },
      { onConflict: 'order_id' }
    )
    .select()
    .single();

  if (error) throw new Error(error.message);

  revalidatePath(`/orders/${d.orderId}`);
  return data;
}

// =====================================================================
// XABARNOMALAR
// =====================================================================

/**
 * RISK: 🟢 Past — RLS "notifications_select": barcha authenticated.
 *
 * ✅ 010-patchdan keyin: `v_my_notifications` view'idan foydalaniladi
 * — bu har bir xabar UCHUN JORIY FOYDALANUVCHI o'zi o'qiganmi-yo'qmi
 * degan (`is_read_by_me`) mustaqil bayroqni qaytaradi.
 */
export async function listNotificationsAction(onlyUnread = false) {
  await requireAuth();

  const supabase = await createClient();

  let query = supabase.from('v_my_notifications').select('*');
  if (onlyUnread) query = query.eq('is_read_by_me', false);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/**
 * ✅ 010-patchdan keyin: bu action endi `notifications.is_read`ni
 * (GLOBAL) o'zgartirmaydi — o'rniga `user_notification_reads`ga JORIY
 * FOYDALANUVCHI uchun alohida qator qo'shadi. Shunda bitta xodim
 * xabarni "o'qidim" deb belgilasa, boshqalar uchun u hamon
 * "o'qilmagan" bo'lib qoladi (masalan kam qoldiq haqidagi xabar barcha
 * omborchilarga alohida-alohida yetib borishi kerak).
 */
export async function markNotificationReadAction(notificationId: string) {
  const user = await requireAuth();

  const parsed = z.string().uuid().safeParse(notificationId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase
    .from('user_notification_reads')
    .upsert(
      { user_id: user.id, notification_id: notificationId },
      { onConflict: 'user_id,notification_id' }
    );

  if (error) throw new Error(error.message);

  revalidatePath('/dashboard');
}
