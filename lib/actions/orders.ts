'use server';

import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import { processReturnAction as _processReturnAction } from './warehouse';

/**
 * Zod xatolarini foydalanuvchiga tushunarli, bitta qatorli xabarga
 * aylantiradi. Barcha action'larda bir xil formatda ishlatiladi.
 */
// =====================================================================
// ZOD SXEMALARI
// =====================================================================

const orderItemSchema = z.object({
  product_id: z.string().uuid('product_id noto\'g\'ri UUID'),
  quantity: z.number().positive('miqdor musbat bo\'lishi kerak'),
});

const paymentSchema = z.object({
  payment_type: z.enum(['naqd', 'karta', 'click', 'payme']),
  amount: z.number().positive('to\'lov summasi musbat bo\'lishi kerak'),
});

const listOrdersSchema = z.object({
  channel: z.enum(['offline', 'api']).optional(),
  status: z.enum(['new', 'processing', 'completed', 'cancelled', 'returned']).optional(),
  customerId: z.string().uuid().optional(),
  limit: z.number().int().positive().max(200).default(50),
});

const createOnlineOrderSchema = z.object({
  channel: z.enum(['api']).default('api'),
  externalOrderId: z.string().min(1).optional(),
  items: z.array(orderItemSchema).min(1, 'kamida bitta mahsulot kerak'),
  customerId: z.string().uuid().optional(),
  payments: z.array(paymentSchema).default([]),
  discountPercent: z.number().min(0).max(100).default(0),
  discountAmount: z.number().min(0).default(0),
  deliveryAddress: z.string().optional(),
  comment: z.string().optional(),
  promoCode: z.string().optional(),
});

const updateFulfillmentStatusSchema = z.object({
  orderId: z.string().uuid(),
  newStatus: z.enum(['pending', 'picking', 'packed', 'shipped', 'delivered', 'returned']),
});

const cancelOrderSchema = z.object({
  orderId: z.string().uuid(),
});

const refundOrderSchema = z.object({
  orderId: z.string().uuid(),
  amount: z.number().positive(),
  paymentType: z.string().min(1, 'to\'lov turi tanlanishi shart'),
  reason: z.string().optional(),
});

// =====================================================================
// O'QISH
// RISK: 🟢 Past — RLS o'zi kanal bo'yicha ko'rinishni cheklaydi
// (kassir=offline, operator=onlayn, admin/menejer/omborchi=hammasi).
// Shuning uchun bu yerda faqat requireAuth() yetarli — QAYSI qatorlar
// qaytishini RLS o'zi hal qiladi.
// =====================================================================

export async function listOrdersAction(filters: z.input<typeof listOrdersSchema>) {
  await requireAuth();

  const parsed = listOrdersSchema.safeParse(filters);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  let query = supabase
    .from('orders')
    .select('*, customers(full_name, phone), order_items(count)')
    .order('created_at', { ascending: false })
    .limit(parsed.data.limit);

  if (parsed.data.channel) query = query.eq('channel', parsed.data.channel);
  if (parsed.data.status) query = query.eq('status', parsed.data.status);
  if (parsed.data.customerId) query = query.eq('customer_id', parsed.data.customerId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

export async function getOrderByIdAction(orderId: string) {
  await requireAuth();

  const parsed = z.string().uuid().safeParse(orderId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('orders')
    .select(
      `*, customers(*), order_items(*, products(sku, barcode, name_i18n)), warehouses(name),
       payments(*), refunds(*), debts(*),
       order_status_history(*), order_fulfillment_history(*),
       cashier:profiles!orders_cashier_id_fkey(full_name)`
    )
    .eq('id', orderId)
    .single();

  // RLS orqali ruxsat yo'q bo'lsa — qator topilmagandek qaytadi (PGRST116),
  // buni "topilmadi" xabariga aylantiramiz (huquq yo'qligini oshkor
  // qilmaslik uchun — xavfsizlik amaliyoti: enumeration oldini olish).
  if (error) throw new Error('Buyurtma topilmadi yoki ko\'rish huquqingiz yo\'q');
  return data;
}

// =====================================================================
// ONLINE ORDER YARATISH (dashboard'dan qo'lda — masalan telefon orqali
// qabul qilingan onlayn buyurtma)
//
// RISK MATRIX: create_order_core — 🟡 O'rta. Faqat admin/menejer/operator
// (operator faqat onlayn buyurtmalar, kassir/omborchi BU YERGA UMUMAN YO'Q —
// "Kassa orqali savdo qila olmaydi" / "order yarata olmaydi" talablari).
//
// TALAB #6: external_order_id + channel DUPLICATE bo'lmasin — DB
// darajasida `external_order_map` unique(channel, external_order_id)
// bilan ALLAQACHON kafolatlangan va `create_online_order()` RPC bu
// holatda YANGI order yaratmasdan MAVJUDINI qaytaradi (idempotent).
// Bu yerda QO'SHIMCHA ilova-darajasidagi tekshiruv — foydalanuvchiga
// "bu buyurtma allaqachon mavjud" degan ANIQ signal berish uchun.
// =====================================================================

export async function createOnlineOrderAction(input: z.input<typeof createOnlineOrderSchema>) {
  await (await import('@/lib/tenant/limits')).assertTenantWritable();
  await requireRole(['admin', 'menejer', 'operator']);

  const parsed = createOnlineOrderSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const data = parsed.data;

  const supabase = await createClient();

  // Talab #6: oldindan duplicate tekshiruvi (aniq xabar uchun — DB
  // baribir idempotent, lekin foydalanuvchi "yangi order yaratildi"
  // deb o'ylab qolmasligi kerak).
  if (data.externalOrderId) {
    const { data: existingMap } = await supabase
      .from('external_order_map')
      .select('order_id')
      .eq('channel', data.channel)
      .eq('external_order_id', data.externalOrderId)
      .maybeSingle();

    if (existingMap) {
      return { alreadyExists: true, orderId: existingMap.order_id };
    }
  }

  const { data: result, error } = await supabase.rpc('create_online_order', {
    p_channel: data.channel,
    p_external_order_id: data.externalOrderId ?? null,
    p_items: data.items,
    p_customer_id: data.customerId ?? null,
    p_payments: data.payments,
    p_discount_percent: data.discountPercent,
    p_discount_amount: data.discountAmount,
    p_delivery_address: data.deliveryAddress ?? null,
    p_comment: data.comment ?? null,
    p_promo_code: data.promoCode ?? null,
  });

  if (error) throw new Error(error.message);

  return { alreadyExists: false, ...result[0] };
}

// =====================================================================
// STATUS BOSHQARUVI
// =====================================================================

/**
 * ⚠️ MUHIM CHEKLOV: DB'da UMUMIY "orders.status'ni X ga o'zgartirish"
 * RPC'si YO'Q. `orders.status` faqat quyidagi ikki yo'l bilan o'zgaradi:
 *   1) `update_order_fulfillment(..., 'delivered')` — statusni avtomatik
 *      'completed' qiladi
 *   2) `cancel_order()` — statusni 'cancelled' qiladi
 * Shuning uchun bu action FAQAT 'cancelled'ga o'tishni qo'llab-quvvatlaydi
 * (cancelOrderAction'ga yo'naltiradi); boshqa maqsadli status
 * o'zgarishlar uchun `updateFulfillmentStatusAction` ishlatilishi kerak.
 * Bu — SQL patch ro'yxatida alohida qayd etilgan bo'shliq.
 */
export async function updateOrderStatusAction(input: { orderId: string; newStatus: 'cancelled' }) {
  if (input.newStatus !== 'cancelled') {
    throw new Error(
      'orders.status faqat "cancelled"ga to\'g\'ridan-to\'g\'ri o\'zgartirilishi mumkin. ' +
        'Boshqa statuslar fulfillment jarayoni orqali (updateFulfillmentStatusAction) avtomatik o\'zgaradi.'
    );
  }
  return cancelOrderAction(input.orderId);
}

/**
 * RISK MATRIX: update_order_fulfillment — 🟡 O'rta. DB darajasida
 * `trg_guard_operator_fulfillment` trigger operator uchun faqat
 * pending/picking/packed'ga ruxsat beradi (SECURITY DEFINER bo'lsa ham
 * trigger baribir ishlaydi) — shuning uchun operator shu action orqali
 * "shipped"/"delivered" qo'yishga urinsa, DB xatosi qaytadi va biz uni
 * to'g'ridan-to'g'ri foydalanuvchiga ko'rsatamiz.
 */
export async function updateFulfillmentStatusAction(
  input: z.input<typeof updateFulfillmentStatusSchema>
) {
  const user = await requireRole(['admin', 'menejer', 'omborchi', 'operator']);

  const parsed = updateFulfillmentStatusSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.rpc('update_order_fulfillment', {
    p_order_id: parsed.data.orderId,
    p_new_status: parsed.data.newStatus,
    p_changed_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/orders/${parsed.data.orderId}`);
}

/**
 * RISK MATRIX: cancel_order — 🟡 O'rta. `cancel_order()` RPC SECURITY
 * DEFINER bo'lgani uchun RLS'ni bypass qiladi — shuning uchun BU YERDA
 * avval oddiy (RLS'ga bo'ysunuvchi) SELECT bilan orderni o'qiymiz: agar
 * kassir boshqa kanaldagi orderni ko'rmoqchi bo'lsa, RLS uni "topilmadi"
 * qilib qaytaradi va cancel amalga oshmaydi — RPC'ning o'ziga yetib
 * bormaydi.
 */
export async function cancelOrderAction(orderId: string) {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'operator']);

  const parsedId = cancelOrderSchema.shape.orderId.safeParse(orderId);
  if (!parsedId.success) throw formatZodError(parsedId.error);

  const supabase = await createClient();

  // RLS-himoyalangan o'qish — kanal mosligini tabiiy tekshiradi
  const { data: order, error: fetchError } = await supabase
    .from('orders')
    .select('id, channel, status')
    .eq('id', orderId)
    .single();

  if (fetchError || !order) {
    throw new Error('Buyurtma topilmadi yoki bekor qilish huquqingiz yo\'q');
  }

  // Qo'shimcha aniqlik: kassir faqat offline, operator faqat onlayn
  if (user.role === 'kassir' && order.channel !== 'offline') {
    throw new Error('Kassir faqat offline buyurtmalarni bekor qila oladi');
  }
  if (user.role === 'operator' && order.channel === 'offline') {
    throw new Error('Operator faqat onlayn buyurtmalarni bekor qila oladi');
  }

  const { error } = await supabase.rpc('cancel_order', {
    p_order_id: orderId,
    p_changed_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/pos');
}

/**
 * RISK MATRIX: process_refund — 🔴 YUQORI (moliyaviy ta'sir).
 * Order kontekstidan chaqirish uchun (POS ekranidan tashqari,
 * masalan buyurtma tafsilot sahifasidan).
 */
export async function refundOrderAction(input: z.input<typeof refundOrderSchema>) {
  const user = await requireRole(['admin', 'menejer', 'kassir']);

  const parsed = refundOrderSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase.rpc('process_refund', {
    p_order_id: parsed.data.orderId,
    p_amount: parsed.data.amount,
    p_payment_type: parsed.data.paymentType,
    p_reason: parsed.data.reason ?? null,
    p_processed_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/orders/${parsed.data.orderId}`);
  return data;
}

/**
 * RISK MATRIX: process_return — 🔴 YUQORI.
 *
 * ⚠️ DRY TUZATISH: bu avval `orders.ts`da ALOHIDA IMPLEMENTATSIYA
 * qilingan edi (warehouse.ts'dagi bilan deyarli bir xil kod —
 * takrorlanish). Endi commerce.ts/operations.ts moduli yozilishi
 * munosabati bilan BITTA MARKAZIY IMPLEMENTATSIYAGA (`warehouse.ts`)
 * jamlandi — `orders.ts`, `operations.ts` faqat ANIQ async wrapper
 * orqali qayta eksport qiladi ("use server" fayllarda `export {x} from
 * 'y'` re-export sintaksisi ISHLAMAYDI — Next.js build vaqtida rad
 * etadi, shuning uchun wrapper funksiya kerak).
 * Buyurtma tafsilot sahifasidan xuddi shu nom bilan chaqirilaveradi.
 */
export async function processReturnAction(...args: Parameters<typeof _processReturnAction>) {
  return _processReturnAction(...args);
}

// Do'kon bo'yicha onlayn buyurtmalar (do'konning omborlari orqali).
export async function listStoreOrdersAction(branchId: string) {
  await requireAuth();
  const id = z.string().uuid().safeParse(branchId);
  if (!id.success) return { store: null, orders: [] as any[] };

  const supabase = await createClient();
  const [{ data: store }, { data: whs }] = await Promise.all([
    supabase.from('branches').select('id, name').eq('id', id.data).maybeSingle(),
    supabase.from('warehouses').select('id').eq('branch_id', id.data),
  ]);
  const whIds = (whs ?? []).map((w: any) => w.id);
  if (!store || whIds.length === 0) return { store, orders: [] as any[] };

  const { data } = await supabase
    .from('orders')
    .select('*, customers(full_name, phone), order_items(count)')
    .in('warehouse_id', whIds)
    .neq('channel', 'offline')
    .order('created_at', { ascending: false })
    .limit(200);
  return { store, orders: (data ?? []) as any[] };
}


/** Sotuvni tahrirlash (Billz uslubi): izoh va to'lov usullari (summa o'zgarmaydi). */
export async function editSaleAction(input: {
  orderId: string;
  comment: string;
  payments: { type: string; amount: number }[] | null;
}): Promise<{ ok: true } | { error: string }> {
  await requireAuth();
  const supabase = await createClient();
  const { error } = await supabase.rpc('edit_sale' as any, {
    p_order: input.orderId,
    p_comment: input.comment,
    p_payments: input.payments,
  } as any);
  if (error) return { error: error.message };
  revalidatePath(`/orders/${input.orderId}`);
  revalidatePath('/transactions');
  return { ok: true };
}

/** Sotuvni tahrirlash tarixi (kim, qachon, nimani o'zgartirdi). */
export async function listSaleEditsAction(orderId: string) {
  await requireAuth();
  const supabase = await createClient();
  const { data } = await supabase
    .from('sale_edits' as any)
    .select('id, editor_name, changes, created_at')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false })
    .limit(50);
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    editor: (r.editor_name as string) ?? '—',
    changes: (r.changes ?? {}) as { comment?: { old: string | null; new: string | null }; payments?: { old: { type: string; amount: number }[]; new: { type: string; amount: number }[] } },
    at: r.created_at as string,
  }));
}

/** "Tranzaksiyani o'chirish": yakunlangan sotuvni butunlay bekor qiladi (faqat admin). */
export async function voidSaleAction(orderId: string): Promise<{ ok: true } | { error: string }> {
  const me = await requireRole(['admin']);
  // Faqat bosh administrator (filialga bog'lanmagan admin) yoki Merko bosh admini
  if (me.branchId !== null && !me.isSuperadmin) return { error: "Tranzaksiyani faqat bosh administrator o'chira oladi" };
  const parsed = z.string().uuid().safeParse(orderId);
  if (!parsed.success) return { error: 'Noto\'g\'ri sotuv' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('void_sale' as any, { p_order_id: orderId } as any);
  if (error) return { error: error.message };
  revalidatePath('/transactions');
  revalidatePath('/orders');
  revalidatePath('/products');
  revalidatePath('/dashboard');
  return { ok: true };
}
