'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import { safeNotify, notifyManagers } from '@/lib/telegram/notify';
import { cashShiftReportTemplate } from '@/lib/telegram/templates';

type PosSaleItem = { product_id: string; quantity: number; price?: number; note?: string };
type PosPayment = { payment_type: string; amount: number };

type CreatePosSaleInput = {
  tillId: string;
  shiftId: string;
  items: PosSaleItem[];
  payments: PosPayment[];
  customerId?: string;
  discountPercent?: number;
  discountAmount?: number;
  promoCode?: string;
  giftCardCode?: string;
  giftCardAmount?: number;
  /** ✅ YANGI: mijoz bonus balansidan ishlatiladigan summa */
  bonusRedeemAmount?: number;
  /** Sotuvchi (kassirdan boshqa bo'lishi mumkin) va sotuv izohi */
  sellerId?: string;
  comment?: string;
  /** Offline queue'dan sinxronlashda frontend generatsiya qilgan barqaror ID */
  clientGeneratedId?: string;
};

/**
 * POS sotuvini yaratadi (create_pos_sale RPC).
 *
 * RISK MATRIX: create_order_core — 🟡 O'RTA xavf (RPC ichida discount
 * limit va till/shift tekshiruvi bor, lekin KIM chaqirayotgani haqida
 * hech narsa bilmaydi). Shuning uchun bu yerda ANIQ requireRole bilan
 * faqat kassir/admin/menejer ruxsat etiladi (operator va omborchi —
 * "Kassa orqali savdo qila olmaydi" talabi shu yerda ham qat'iylashadi,
 * garchi DB darajasida trigger orqali ham bloklangan bo'lsa-da —
 * ikki qatlamli himoya).
 */
export async function createPosSaleAction(input: CreatePosSaleInput) {
  await (await import('@/lib/tenant/limits')).assertTenantWritable();
  const user = await requireRole(['admin', 'menejer', 'kassir']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('create_pos_sale', {
    p_till_id: input.tillId,
    p_shift_id: input.shiftId,
    p_cashier_id: user.id,
    p_items: input.items,
    p_payments: input.payments,
    p_customer_id: input.customerId ?? null,
    p_discount_percent: input.discountPercent ?? 0,
    p_discount_amount: input.discountAmount ?? 0,
    p_promo_code: input.promoCode ?? null,
    p_gift_card_code: input.giftCardCode ?? null,
    p_gift_card_amount: input.giftCardAmount ?? null,
    p_bonus_redeem_amount: input.bonusRedeemAmount ?? 0,
    p_client_generated_id: input.clientGeneratedId ?? null,
  });

  if (error) {
    // PostgreSQL'dan kelgan xato xabari (masalan "Omborda yetarli
    // qoldiq yo'q...") to'g'ridan-to'g'ri foydalanuvchiga tushunarli —
    // shuning uchun qayta formatlanmasdan uzatiladi.
    // Ishlab chiqarishda tashlangan xato matni yashiriladi — shuning uchun qaytaramiz.
    return { error: await humanizeStockError(supabase, error.message) } as const;
  }

  // Sotuvchi va izoh — RPC qabul qilmaydi, shuning uchun sotuvdan keyin
  // yoziladi (faqat shu kassir hozir yaratgan buyurtmaga).
  const row = data?.[0];
  if (row?.out_order_id && (input.sellerId || input.comment)) {
    const admin = createAdminClient(user.tenantId);
    const patch: Record<string, unknown> = {};
    if (input.sellerId) patch.seller_id = input.sellerId;
    if (input.comment) patch.comment = input.comment.slice(0, 500);
    await admin
      .from('orders')
      .update(patch)
      .eq('id', row.out_order_id)
      .eq('cashier_id', user.id)
      .eq('tenant_id', user.tenantId ?? '');
  }

  // Mijoz botga ulangan bo'lsa — chekni Telegramga yuboramiz (xato sotuvga ta'sir qilmaydi).
  if (input.customerId && row?.out_order_number) {
    try {
      const { data: names } = await supabase
        .from('products')
        .select('id, name_i18n, sale_price')
        .in('id', input.items.map((i) => i.product_id));
      const byId = new Map(((names ?? []) as any[]).map((p) => [p.id, p]));
      const { sendReceiptToCustomer } = await import('@/lib/telegram/customers');
      await sendReceiptToCustomer({
        customerId: input.customerId,
        orderId: row.out_order_id,
        orderNumber: String(row.out_order_number),
        total: Number(row.out_total_amount),
        items: input.items.map((i) => ({
          name: byId.get(i.product_id)?.name_i18n?.uz ?? '—',
          quantity: i.quantity,
          price: i.price ?? Number(byId.get(i.product_id)?.sale_price ?? 0),
        })),
      });
    } catch (e) {
      console.error('[receipt→telegram]', e instanceof Error ? e.message : e);
    }
  }

  let loyaltyRewards: { name: string; bonus: number; note: string | null }[] = [];
  if (input.customerId && row?.out_order_id) {
    try {
      const { getLoyaltyStatus } = await import('@/lib/telegram/customers');
      loyaltyRewards = (await getLoyaltyStatus(input.customerId, row.out_order_id)).rewards;
    } catch {
      /* sodiqlik ma'lumoti ixtiyoriy */
    }
  }

  revalidatePath('/pos');
  revalidatePath('/warehouse/stock');

  return { ...data[0], loyaltyRewards };
}

/**
 * Joriy kassaning ochiq smenasini oladi (bo'lsa). POS sahifasi
 * yuklanishida "smena ochish kerakmi yoki savdo qilsa bo'ladimi"ni
 * aniqlash uchun ishlatiladi.
 */
export async function getOpenShiftForTillAction(tillId: string) {
  await requireRole(['admin', 'menejer', 'kassir']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('shifts')
    .select('*')
    .eq('till_id', tillId)
    .eq('status', 'open')
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}


type OpenShiftInput = { tillId: string; openingCash: number };

/**
 * RISK MATRIX: open_shift — 🟡 O'rta. Faqat kassir/admin/menejer.
 */
export async function openShiftAction(input: OpenShiftInput) {
  const user = await requireRole(['admin', 'menejer', 'kassir']);
  if (!user.canManageShift) throw new Error("Smenani ochish/yopish huquqingiz yo'q — bosh administratorga murojaat qiling");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('open_shift', {
    p_till_id: input.tillId,
    p_cashier_id: user.id,
    p_opening_cash: input.openingCash,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/pos');
  return data;
}

type CloseShiftInput = { shiftId: string; closingCash: number };

/**
 * RISK MATRIX: close_shift — 🟡 O'rta (moliyaviy solishtirish).
 */
export async function closeShiftAction(input: CloseShiftInput) {
  const user = await requireRole(['admin', 'menejer', 'kassir']);
  if (!user.canManageShift) throw new Error("Smenani ochish/yopish huquqingiz yo'q — bosh administratorga murojaat qiling");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('close_shift', {
    p_shift_id: input.shiftId,
    p_closing_cash: input.closingCash,
    p_closed_by: user.id,
  });

  // ✅ IDEMPOTENTLIK: close_shift() RPC bitta smenani FAQAT BIR MARTA
  // yopa oladi (ichida "status <> 'open'" tekshiruvi bor — 003-modul)
  // — qayta chaqirilsa xato qaytaradi va shu yerda to'xtaydi. Demak
  // Telegram bildirishnoma ham TABIIY ravishda bir marta yuboriladi
  // (qo'shimcha dedup logikasi shart emas).
  if (error) throw new Error(error.message);
  const result = data[0];

  revalidatePath('/pos');

  // ✅ TELEGRAM BILDIRISHNOMA — safeNotify() orqali: smena allaqachon
  // MUVAFFAQIYATLI yopilgan (yuqorida), shuning uchun Telegram xatosi
  // bu natijaga ta'sir qilmaydi.
  const { data: shiftInfo } = await supabase
    .from('shifts')
    .select('opening_cash, profiles(full_name), tills(name)')
    .eq('id', input.shiftId)
    .maybeSingle();

  if (shiftInfo) {
    await safeNotify(() =>
      notifyManagers(
        cashShiftReportTemplate({
          cashierName: (shiftInfo as any).profiles?.full_name ?? 'Noma\'lum',
          tillName: (shiftInfo as any).tills?.name ?? '—',
          openingCash: Number(shiftInfo.opening_cash),
          closingCash: input.closingCash,
          expectedCash: Number(result.out_expected_cash),
          difference: Number(result.out_difference),
        }),
        { relatedType: 'shift_report', relatedId: input.shiftId }
      )
    );
  }

  return result;
}

/**
 * RISK MATRIX: process_refund — 🔴 YUQORI (moliyaviy ta'sir). Faqat
 * admin/menejer/kassir, lekin summa RPC ichida paid_amount bilan
 * cheklangan (ortiqcha refund qilib bo'lmaydi).
 */
export async function processRefundAction(input: {
  orderId: string;
  amount: number;
  paymentType: string;
  reason?: string;
}) {
  const user = await requireRole(['admin', 'menejer', 'kassir']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('process_refund', {
    p_order_id: input.orderId,
    p_amount: input.amount,
    p_payment_type: input.paymentType,
    p_reason: input.reason ?? null,
    p_processed_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath('/orders');
  return data;
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat o'qish) — POS'da "Tez-tez sotiladi" bo'limi
// uchun. Oxirgi 30 kunda eng ko'p sotilgan mahsulot ID'larini qaytaradi
// (miqdoriga qarab saralangan); mahsulot ma'lumotlarini frontend
// mavjud `products` ro'yxatidan o'zi moslashtiradi.
// =====================================================================
export async function getFrequentlySoldProductIdsAction(limit = 8) {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('get_frequently_sold_products', { p_limit: limit });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row: any) => row.product_id as string);
}

/** Kassada "Sotuvchi" tanlash uchun — faol xodimlar (faqat ism). */
export async function listPosSellersAction(): Promise<{ id: string; fullName: string }[]> {
  const me = await requireRole(['admin', 'menejer', 'kassir']);
  const admin = createAdminClient(me.tenantId);
  const { data } = await admin
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('tenant_id', me.tenantId ?? '')
    .eq('is_active', true)
    .in('role', ['admin', 'menejer', 'kassir'])
    .order('full_name');
  return ((data ?? []) as any[]).map((p) => ({ id: p.id, fullName: p.full_name }));
}

/** "Omborda yetarli qoldiq yo'q (product: <uuid>, ombor: <uuid>). Mavjud: 0, kerak: 1" →
 * mahsulot va do'kon nomi bilan tushunarli xabar + qoldiq qaysi omborda borligi. */
async function humanizeStockError(supabase: Awaited<ReturnType<typeof createClient>>, msg: string): Promise<string> {
  const m = msg.match(/product:\s*([0-9a-f-]{36})[\s\S]*?ombor:\s*([0-9a-f-]{36})[\s\S]*?Mavjud:\s*([\d.,]+)[\s\S]*?kerak:\s*([\d.,]+)/i);
  if (!m) return msg;
  const [, pid, wid, have, need] = m;
  try {
    const [{ data: p }, { data: w }, { data: elsewhere }] = await Promise.all([
      supabase.from('products').select('name_i18n, sku').eq('id', pid).maybeSingle(),
      supabase.from('warehouses').select('name').eq('id', wid).maybeSingle(),
      supabase.from('stock_batches').select('remaining_quantity, warehouses(name)').eq('product_id', pid).gt('remaining_quantity', 0),
    ]);
    const name = (p as any)?.name_i18n?.uz || (p as any)?.sku || 'Mahsulot';
    const store = (w as any)?.name || 'shu do‘kon';
    const byWh = new Map<string, number>();
    ((elsewhere ?? []) as any[]).forEach((b) => {
      const n = b.warehouses?.name ?? '—';
      byWh.set(n, (byWh.get(n) ?? 0) + Number(b.remaining_quantity));
    });
    const fmt = (v: string) => String(Number(v.replace(',', '.')));
    let text = `«${name}» — «${store}» omborida qoldiq yetarli emas (bor: ${fmt(have)}, kerak: ${fmt(need)}).`;
    const other = Array.from(byWh.entries()).filter(([n]) => n !== store);
    if (other.length) text += ` Bu mahsulot boshqa omborda bor: ${other.map(([n, q]) => `${n} — ${q} ta`).join(', ')}. Avval shu do‘konga ko‘chiring.`;
    else text += ' Avval kirim qiling yoki savatdan olib tashlang.';
    return text;
  } catch {
    return msg;
  }
}
