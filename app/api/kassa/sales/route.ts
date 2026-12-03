import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createAdminClient } from '@/lib/supabase/admin';
import { createPosSaleAction } from '@/lib/actions/pos';
import { fail, handle, ok } from '@/lib/kassa/http';

export const dynamic = 'force-dynamic';

type Body = {
  clientId: string;
  tillId: string;
  shiftId: string;
  items: { product_id: string; quantity: number; price?: number }[];
  payments: { payment_type: string; amount: number }[];
  customerId?: string | null;
  discountAmount?: number;
  bonusRedeemAmount?: number;
  comment?: string;
  offline?: boolean;
  createdAt?: string;
};

const STOCK_ERR = /qoldiq|stock|yetarli|insufficient/i;

/**
 * Sotuv. `clientId` — ilova yaratgan barqaror ID: bir sotuv ikki marta
 * yuborilsa ham bitta buyurtma bo'ladi (create_pos_sale ichida tekshiriladi).
 * Internetsiz qilingan sotuvda omborda yetmasa — sotuv yo'qolmaydi: yetmagan
 * qoldiq "oflayn sotuv tuzatishi" sifatida kirim qilinadi, admin ogohlantiriladi.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await getCurrentUser();
    if (!user) return fail('Sessiya tugagan — qayta kiring', 401);
    const b = (await req.json().catch(() => null)) as Body | null;
    if (!b?.clientId || !b.tillId || !b.shiftId || !Array.isArray(b.items) || !b.items.length) return fail("Sotuv ma'lumoti to'liq emas");

    const input = {
      tillId: b.tillId,
      shiftId: b.shiftId,
      items: b.items.map((i) => ({ product_id: i.product_id, quantity: Number(i.quantity), ...(i.price != null ? { price: Number(i.price) } : {}) })),
      payments: b.payments.map((p) => ({ payment_type: p.payment_type, amount: Number(p.amount) })),
      customerId: b.customerId ?? undefined,
      discountAmount: Number(b.discountAmount ?? 0) || 0,
      bonusRedeemAmount: Number(b.bonusRedeemAmount ?? 0) || 0,
      comment: b.offline ? [b.comment, `Oflayn sotuv${b.createdAt ? ` (${b.createdAt})` : ''}`].filter(Boolean).join(' · ') : b.comment,
      clientGeneratedId: b.clientId,
    };

    let r: any = await createPosSaleAction(input);
    let corrected: { name: string; qty: number }[] = [];
    if (r && 'error' in r && b.offline && STOCK_ERR.test(String(r.error))) {
      corrected = await fixOfflineStock(user.tenantId, user.id, b.tillId, input.items);
      if (corrected.length) r = await createPosSaleAction(input);
    }
    if (r && 'error' in r) return fail(String(r.error));

    if (corrected.length) {
      try {
        const { notifyManagers, safeNotify } = await import('@/lib/telegram/notify');
        const { escapeHtml } = await import('@/lib/telegram/templates');
        await safeNotify(() =>
          notifyManagers(
            `⚠️ <b>Oflayn sotuv: qoldiq yetmagan</b>\nKassa internetsiz sotgan, ombor qoldig'i tuzatildi:\n${corrected.map((c) => `• ${escapeHtml(c.name)}: +${c.qty}`).join('\n')}\n\nChek: ${r.out_order_number ?? ''}. Omborni tekshiring.`,
            { relatedType: 'offline_stock', relatedId: r.out_order_id } as any
          )
        );
      } catch {
        /* xabar ixtiyoriy */
      }
    }

    return ok({
      orderId: r.out_order_id,
      orderNumber: r.out_order_number != null ? String(r.out_order_number) : null,
      total: Number(r.out_total_amount ?? 0),
      bonusEarned: Number(r.out_bonus_earned ?? r.out_bonus_amount ?? 0),
      stockCorrected: corrected,
      loyaltyRewards: r.loyaltyRewards ?? [],
    });
  });
}

/** Oflayn sotuvda yetmagan qoldiqni kassa filiali omboriga kirim qiladi. */
async function fixOfflineStock(tenantId: string | null, userId: string, tillId: string, items: { product_id: string; quantity: number }[]) {
  if (!tenantId) return [];
  const db = createAdminClient(tenantId);
  const { data: till } = await db.from('tills').select('branch_id').eq('id', tillId).eq('tenant_id', tenantId).maybeSingle();
  if (!till) return [];
  const { data: whs } = await db.from('warehouses').select('id').eq('tenant_id', tenantId).eq('branch_id', (till as any).branch_id).eq('is_active', true);
  const whIds = ((whs ?? []) as any[]).map((w) => w.id as string);
  if (!whIds.length) return [];
  const need = new Map<string, number>();
  for (const i of items) need.set(i.product_id, (need.get(i.product_id) ?? 0) + Number(i.quantity));
  const ids = Array.from(need.keys());
  const [{ data: st }, { data: prods }] = await Promise.all([
    db.from('warehouse_stock').select('product_id, total_quantity').in('warehouse_id', whIds).in('product_id', ids),
    db.from('products').select('id, cost_price, name_i18n').in('id', ids).eq('tenant_id', tenantId),
  ]);
  const have = new Map<string, number>();
  for (const s of (st ?? []) as any[]) have.set(s.product_id, (have.get(s.product_id) ?? 0) + Number(s.total_quantity));
  const out: { name: string; qty: number }[] = [];
  for (const [pid, q] of need) {
    const short = q - (have.get(pid) ?? 0);
    if (short <= 0) continue;
    const p = ((prods ?? []) as any[]).find((x) => x.id === pid);
    if (!p) continue;
    const { error } = await db.rpc('receive_stock_batch', {
      p_product_id: pid,
      p_warehouse_id: whIds[0],
      p_quantity: short,
      p_cost_price: Number(p.cost_price ?? 0),
      p_lot_number: null,
      p_batch_number: 'OFLAYN-TUZATISH',
      p_manufacture_date: null,
      p_expiration_date: null,
      p_supplier_id: null,
      p_created_by: userId,
    });
    if (!error) out.push({ name: p.name_i18n?.uz ?? '—', qty: short });
  }
  return out;
}
