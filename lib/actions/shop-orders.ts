'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireOwner, requireRole } from '@/lib/auth/require-role';
import { createAdminClient } from '@/lib/supabase/admin';

/** 🛒 Bot buyurtmalari sozlamasi — faqat bosh administrator. */
const settingsSchema = z.object({
  enabled: z.boolean(),
  card: z.string().max(40),
  cardName: z.string().max(80),
  pickup: z.boolean(),
  delivery: z.boolean(),
  fee: z.number().min(0).max(10_000_000),
  note: z.string().max(200),
});

export async function saveShopOrderSettingsAction(input: z.input<typeof settingsSchema>): Promise<{ ok: true } | { error: string }> {
  const user = await requireOwner();
  if (!user.tenantId) return { error: 'Biznes aniqlanmadi' };
  const p = settingsSchema.safeParse(input);
  if (!p.success) return { error: "Ma'lumotlar noto'g'ri" };
  const d = p.data;
  const digits = d.card.replace(/\D/g, '');
  if (d.enabled && digits.length !== 16) return { error: 'Karta raqami 16 ta raqamdan iborat bo\'lishi kerak' };
  if (d.enabled && !d.pickup && !d.delivery) return { error: 'Kamida bitta usulni yoqing: olib ketish yoki yetkazish' };
  const { data: t } = await createAdminClient(user.tenantId).from('tenants').select('modules').eq('id', user.tenantId).maybeSingle();
  if (d.enabled && (t as any)?.modules?.online_orders === false) return { error: "«Onlayn buyurtmalar» moduli tarifingizda yo'q (Biznes yoki Pro)" };
  const { error } = await createAdminClient(user.tenantId)
    .from('company_settings')
    .update({
      shop_orders_enabled: d.enabled,
      shop_card: digits ? digits.replace(/(\d{4})(?=\d)/g, '$1 ') : null,
      shop_card_name: d.cardName.trim() || null,
      shop_pickup: d.pickup,
      shop_delivery: d.delivery,
      shop_delivery_fee: d.fee,
      shop_delivery_note: d.note.trim() || null,
    } as any)
    .eq('tenant_id', user.tenantId);
  if (error) return { error: error.message };
  revalidatePath('/settings/online-store');
  return { ok: true };
}

export async function getShopOrderSettings() {
  const user = await requireRole(['admin', 'menejer', 'operator', 'kassir']);
  if (!user.tenantId) throw new Error('Biznes aniqlanmadi');
  const { data } = await createAdminClient(user.tenantId)
    .from('company_settings')
    .select('shop_orders_enabled, shop_card, shop_card_name, shop_pickup, shop_delivery, shop_delivery_fee, shop_delivery_note')
    .eq('tenant_id', user.tenantId)
    .maybeSingle();
  const c = (data ?? {}) as Record<string, any>;
  return {
    enabled: !!c.shop_orders_enabled,
    card: String(c.shop_card ?? ''),
    cardName: String(c.shop_card_name ?? ''),
    pickup: c.shop_pickup !== false,
    delivery: c.shop_delivery === true,
    fee: Number(c.shop_delivery_fee ?? 0),
    note: String(c.shop_delivery_note ?? ''),
  };
}

export async function listShopOrdersAction() {
  const user = await requireRole(['admin', 'menejer', 'operator', 'kassir']);
  if (!user.tenantId) return [];
  const { tenantShopOrders } = await import('@/lib/shop-orders/server');
  return tenantShopOrders(user.tenantId);
}

export async function changeShopOrderAction(id: string, action: 'accept' | 'cancel' | 'ready' | 'shipped' | 'done', reason?: string) {
  const user = await requireRole(['admin', 'menejer', 'operator', 'kassir']);
  if (!user.tenantId || !z.string().uuid().safeParse(id).success) return { error: 'Buyurtma topilmadi' };
  const { changeShopOrder } = await import('@/lib/shop-orders/server');
  const r = await changeShopOrder(user.tenantId, id, action, user.fullName || 'Xodim', reason);
  revalidatePath('/orders/bot');
  if ('error' in r) return { error: r.error };
  return { ok: true as const };
}

/** Sayt ichidagi jonli bildirishnoma: yangi (tasdiqlanmagan) bot buyurtmalari. */
export async function pendingShopOrdersAction() {
  const user = await requireRole(['admin', 'menejer', 'operator', 'kassir']).catch(() => null);
  if (!user?.tenantId) return { count: 0, latest: [] as { id: string; number: number; customer_name: string | null; total: number; created_at: string }[] };
  const { pendingShopOrders } = await import('@/lib/shop-orders/server');
  return pendingShopOrders(user.tenantId);
}
