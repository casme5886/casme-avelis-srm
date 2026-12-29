'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/require-role';
import { createPosSaleAction } from '@/lib/actions/pos';
import { processReturnAction } from '@/lib/actions/warehouse';

/** Almashtirish to'lov turi: eski sotuvdan qaytgan pul yangi sotuvga o'tadi (kassaga naqd tushmaydi). */
const EXCHANGE_PAY = 'almashtirish';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Almashtirish qaysi kassada o'tkaziladi: sotuv faqat shu foydalanuvchining o'zi ochgan
 * smenada bo'lishi mumkin (DB qoidasi: smena kassiri = sotuvchi).
 */
async function resolveTill(supabase: SupabaseClient, user: { id: string; tillId: string | null }) {
  const { data } = await supabase
    .from('shifts')
    .select('id, till_id')
    .eq('cashier_id', user.id)
    .eq('status', 'open')
    .order('started_at', { ascending: false })
    .limit(5);
  const list = (data ?? []) as { id: string; till_id: string }[];
  if (!list.length) return null;
  const saved = (await cookies()).get('pos_till')?.value;
  const pick = list.find((s) => s.till_id === user.tillId) ?? list.find((s) => s.till_id === saved) ?? list[0];
  return { tillId: pick.till_id, shiftId: pick.id };
}

async function tillWarehouseId(supabase: SupabaseClient, tillId: string) {
  const { data: till } = await supabase.from('tills').select('branch_id, branches(warehouses(id))').eq('id', tillId).maybeSingle();
  return ((till as any)?.branches?.warehouses?.[0]?.id as string | undefined) ?? null;
}

/** Almashtirish uchun yangi mahsulot qidirish (nomi / SKU / shtrix-kod) — kassa omboridagi qoldiq bilan. */
export async function searchExchangeProductsAction(query: string, orderId?: string) {
  const user = await requireRole(['admin', 'menejer', 'kassir']);
  const supabase = await createClient();
  const q = query.trim();
  if (q.length < 2) return [];
  const safe = q.replace(/[%,()]/g, ' ');
  const { data } = await supabase
    .from('products')
    .select('id, name_i18n, sku, barcode, sale_price, is_variant_parent, parent_id')
    .eq('is_active', true)
    .eq('is_variant_parent', false)
    .or(`name_i18n->>uz.ilike.%${safe}%,sku.ilike.%${safe}%,barcode.eq.${safe}`)
    .limit(25);
  const rows = (data ?? []) as any[];
  if (!rows.length) return [];

  const till = await resolveTill(supabase, user);
  const wh = till ? await tillWarehouseId(supabase, till.tillId) : null;
  const stock: Record<string, number> = {};
  if (wh) {
    const { data: st } = await supabase
      .from('warehouse_stock')
      .select('product_id, total_quantity')
      .eq('warehouse_id', wh)
      .in('product_id', rows.map((r) => r.id));
    for (const s of (st ?? []) as any[]) stock[s.product_id] = Number(s.total_quantity) || 0;
  }
  return rows.map((r) => ({
    id: r.id as string,
    name: (r.name_i18n?.uz as string) ?? '—',
    sku: (r.sku as string | null) ?? null,
    price: Number(r.sale_price ?? 0),
    stock: wh ? (stock[r.id] ?? 0) : null,
  }));
}

/**
 * Almashtirish: eski sotuvdan tanlangan mahsulotlar qaytariladi va o'rniga yangi sotuv yaratiladi.
 * Qaytgan summa yangi sotuvga «almashtirish» to'lovi sifatida o'tadi; farqni mijoz to'laydi
 * yoki (yangi mahsulot arzon bo'lsa) farq mijozga qaytariladi.
 */
export async function exchangeSaleAction(input: {
  orderId: string;
  orderNumber: string;
  returns: { orderItemId: string; quantity: number; value: number }[];
  newItems: { product_id: string; quantity: number }[];
  diffPaymentType: string;
  reason: string;
  isResellable: boolean;
}): Promise<{ ok: true; newOrderNumber: string | null; diff: number } | { error: string }> {
  try {
    const user = await requireRole(['admin', 'menejer', 'kassir']);
    const supabase = await createClient();
    const returns = input.returns.filter((r) => r.quantity > 0);
    const items = input.newItems.filter((i) => i.quantity > 0);
    if (!returns.length) return { error: 'Qaytariladigan mahsulotni tanlang' };
    if (!items.length) return { error: "O'rniga beriladigan mahsulotni tanlang" };

    const credit = Math.round(returns.reduce((a, r) => a + Math.max(0, r.value), 0));

    const till = await resolveTill(supabase, user);
    if (!till) return { error: "Sizda ochiq smena yo'q — avval Kassa (POS)da smenani oching, keyin almashtiring" };

    // Yangi mahsulotlar narxi (serverdagi sotuv narxi)
    const { data: prods } = await supabase.from('products').select('id, sale_price').in('id', items.map((i) => i.product_id));
    const priceOf = new Map(((prods ?? []) as any[]).map((p) => [p.id, Number(p.sale_price ?? 0)]));
    const newTotal = Math.round(items.reduce((a, i) => a + (priceOf.get(i.product_id) ?? 0) * i.quantity, 0));
    const fromCredit = Math.min(credit, newTotal);
    const toPay = Math.max(0, newTotal - credit);
    const toRefund = Math.max(0, credit - newTotal);

    const { data: orig } = await supabase.from('orders').select('customer_id').eq('id', input.orderId).maybeSingle();

    // 1) Yangi sotuv (qoldiq yetmasa shu yerda to'xtaydi — hech narsa o'zgarmaydi)
    const payments = [
      ...(fromCredit > 0 ? [{ payment_type: EXCHANGE_PAY, amount: fromCredit }] : []),
      ...(toPay > 0 ? [{ payment_type: input.diffPaymentType || 'naqd', amount: toPay }] : []),
    ];
    const sale: any = await createPosSaleAction({
      tillId: till.tillId,
      shiftId: till.shiftId,
      items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
      payments,
      customerId: (orig as any)?.customer_id ?? undefined,
      comment: `Almashtirish: #${input.orderNumber}`,
    });
    if (sale?.error) return { error: sale.error };
    const newOrderNumber = (sale?.out_order_number as string | undefined) ?? null;

    // 2) Eski sotuvdan qaytarish — qaytgan pul yangi sotuvga o'tdi («almashtirish»)
    const reason = `${input.reason || 'Almashtirish'}${newOrderNumber ? ` → #${newOrderNumber}` : ''}`;
    let left = fromCredit;
    for (let n = 0; n < returns.length; n++) {
      const r = returns[n];
      const share = n === returns.length - 1 ? left : Math.min(left, Math.round((fromCredit * Math.max(0, r.value)) / (credit || 1)));
      left -= share;
      await processReturnAction({
        orderItemId: r.orderItemId,
        quantity: r.quantity,
        reason,
        isResellable: input.isResellable,
        refundAmount: Math.max(0, share),
        refundPaymentType: EXCHANGE_PAY,
      });
    }

    // 3) Yangi mahsulot arzon bo'lsa — farq mijozga qaytariladi
    if (toRefund > 0) {
      const { error } = await supabase.rpc('process_refund', {
        p_order_id: input.orderId,
        p_amount: toRefund,
        p_payment_type: input.diffPaymentType || 'naqd',
        p_reason: `Almashtirish farqi${newOrderNumber ? ` → #${newOrderNumber}` : ''}`,
        p_processed_by: user.id,
      });
      if (error) return { error: `Almashtirildi, lekin farqni qaytarishda xato: ${error.message}` };
    }

    revalidatePath('/transactions');
    revalidatePath('/returns');
    revalidatePath('/pos');
    return { ok: true, newOrderNumber, diff: newTotal - credit };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/NEXT_REDIRECT/.test(msg)) throw e;
    console.error('[exchange] failed', input.orderId, msg);
    return { error: msg || 'Almashtirishda xatolik' };
  }
}
