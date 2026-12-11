'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireOwner, requireRole } from '@/lib/auth/require-role';
import { createAdminClient } from '@/lib/supabase/admin';
import { normTaxi } from '@/lib/shop-orders/taxi';

/** 🛒 Bot buyurtmalari sozlamasi — faqat bosh administrator. */
const settingsSchema = z.object({
  enabled: z.boolean(),
  card: z.string().max(40),
  cardName: z.string().max(80),
  pickup: z.boolean(),
  delivery: z.boolean(),
  payCash: z.boolean(),
  payCard: z.boolean(),
  fee: z.number().min(0).max(10_000_000),
  baseKm: z.number().min(0).max(500),
  perKm: z.number().min(0).max(1_000_000),
  maxKm: z.number().min(0).max(1000),
  taxi: z.object({ card: z.array(z.string().max(40)).max(12), cash: z.array(z.string().max(40)).max(12) }),
  note: z.string().max(200),
  post: z.boolean().default(false),
  postServices: z.array(z.string().max(40)).max(12).default([]),
  postFee: z.number().min(0).max(10_000_000).default(0),
  postCod: z.boolean().default(false),
  postFromRegion: z.string().max(60).default(''),
  postFromDistrict: z.string().max(60).default(''),
  itemGrams: z.number().int().min(10).max(50_000).default(150),
  postManualDays: z.string().max(30).default(''),
  btsLogin: z.string().max(80).default(''),
  /** Bo'sh — eski parol saqlanib qoladi */
  btsPassword: z.string().max(120).default(''),
  btsServer: z.string().max(120).default(''),
});

export async function saveShopOrderSettingsAction(input: z.input<typeof settingsSchema>): Promise<{ ok: true } | { error: string }> {
  const user = await requireOwner();
  if (!user.tenantId) return { error: 'Biznes aniqlanmadi' };
  const p = settingsSchema.safeParse(input);
  if (!p.success) return { error: "Ma'lumotlar noto'g'ri" };
  const d = p.data;
  const digits = d.card.replace(/\D/g, '');
  if (d.enabled && !d.payCash && !d.payCard) return { error: "Kamida bitta to'lov turini yoqing: naqd yoki karta" };
  if (d.enabled && d.payCard && digits.length !== 16) return { error: 'Karta raqami 16 ta raqamdan iborat bo\'lishi kerak' };
  if (d.enabled && !d.pickup && !d.delivery && !d.post) return { error: 'Kamida bitta usulni yoqing: olib ketish, yetkazish yoki pochta' };
  const postServices = [...new Set(d.postServices.map((x) => x.trim()).filter(Boolean))];
  if (d.enabled && d.post && !postServices.length) return { error: 'Viloyatlarga yuborish uchun kamida bitta pochtani tanlang' };
  const { isUzRegion } = await import('@/lib/uz-regions');
  if (d.enabled && d.post && !isUzRegion(d.postFromRegion, d.postFromDistrict)) return { error: "Pochtani qaysi viloyat va tumandan jo'natishingizni tanlang" };
  if (d.enabled && d.post && !d.payCard && !d.postCod) return { error: "Pochta uchun karta to'lovini yoki «olganda to'lash»ni yoqing" };
  const { data: t } = await createAdminClient(user.tenantId).from('tenants').select('modules').eq('id', user.tenantId).maybeSingle();
  if (d.enabled && (t as any)?.modules?.online_orders === false) return { error: "«Onlayn buyurtmalar» moduli tarifingizda yo'q (Biznes yoki Pro)" };
  const { error } = await createAdminClient(user.tenantId)
    .from('company_settings')
    .update({
      shop_orders_enabled: d.enabled,
      shop_card: digits ? digits.replace(/(\d{4})(?=\d)/g, '$1 ') : null,
      shop_card_name: d.cardName.trim() || null,
      shop_pickup: d.pickup,
      shop_pay_cash: d.payCash,
      shop_pay_card: d.payCard,
      shop_delivery: d.delivery,
      shop_delivery_fee: d.fee,
      shop_delivery_base_km: d.baseKm,
      shop_delivery_per_km: d.perKm,
      shop_delivery_max_km: d.maxKm,
      shop_taxi: normTaxi(d.taxi),
      shop_delivery_note: d.note.trim() || null,
      shop_post: d.post,
      shop_post_services: postServices,
      shop_post_fee: d.postFee,
      shop_post_cod: d.postCod,
      shop_post_from_region: d.postFromRegion || null,
      shop_post_from_district: d.postFromDistrict || null,
      shop_post_item_grams: d.itemGrams,
      shop_post_manual_days: d.postManualDays.trim() || null,
      bts_login: d.btsLogin.trim() || null,
      bts_server: /^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(d.btsServer.trim()) ? d.btsServer.trim().replace(/\/+$/, '') : null,
      ...(d.btsLogin.trim()
        ? d.btsPassword
          ? { bts_password_enc: (await import('@/lib/crypto/secret')).encryptSecret(d.btsPassword) }
          : {}
        : { bts_password_enc: null }),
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
    .select('*')
    .eq('tenant_id', user.tenantId)
    .maybeSingle();
  const c = (data ?? {}) as Record<string, any>;
  return {
    enabled: !!c.shop_orders_enabled,
    card: String(c.shop_card ?? ''),
    cardName: String(c.shop_card_name ?? ''),
    pickup: c.shop_pickup !== false,
    payCash: c.shop_pay_cash !== false,
    payCard: c.shop_pay_card !== false,
    delivery: c.shop_delivery === true,
    fee: Number(c.shop_delivery_fee ?? 0),
    baseKm: Number(c.shop_delivery_base_km ?? 0),
    perKm: Number(c.shop_delivery_per_km ?? 0),
    maxKm: Number(c.shop_delivery_max_km ?? 0),
    hasStoreGeo: c.geo_lat != null && c.geo_lng != null,
    storeGeo: c.geo_lat != null && c.geo_lng != null ? { lat: Number(c.geo_lat), lng: Number(c.geo_lng) } : null,
    taxi: normTaxi(c.shop_taxi),
    note: String(c.shop_delivery_note ?? ''),
    post: c.shop_post === true,
    postServices: ((c.shop_post_services ?? []) as string[]).filter(Boolean),
    postFee: Number(c.shop_post_fee ?? 0),
    postCod: c.shop_post_cod === true,
    postFromRegion: String(c.shop_post_from_region ?? ''),
    postFromDistrict: String(c.shop_post_from_district ?? ''),
    itemGrams: Number(c.shop_post_item_grams ?? 150) || 150,
    postManualDays: String(c.shop_post_manual_days ?? ''),
    btsLogin: String(c.bts_login ?? ''),
    btsHasPassword: !!c.bts_password_enc,
    btsServer: String(c.bts_server ?? ''),
  };
}

/** BTS API ulanishini tekshirish (login/parol to'g'rimi). Parol bo'sh bo'lsa — saqlangani ishlatiladi. */
export async function testBtsConnectionAction(input: { login: string; password: string; server: string }): Promise<{ ok: true } | { error: string }> {
  const user = await requireOwner();
  if (!user.tenantId) return { error: 'Biznes aniqlanmadi' };
  const login = String(input.login ?? '').trim();
  if (!login) return { error: 'BTS loginini yozing' };
  let password = String(input.password ?? '');
  if (!password) {
    const { data } = await createAdminClient(user.tenantId).from('company_settings').select('bts_password_enc').eq('tenant_id', user.tenantId).maybeSingle();
    password = (await import('@/lib/crypto/secret')).decryptSecret((data as any)?.bts_password_enc) ?? '';
  }
  if (!password) return { error: 'BTS parolini yozing' };
  const server = /^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(String(input.server ?? '').trim()) ? String(input.server).trim().replace(/\/+$/, '') : 'https://apitest.bts.uz:28345';
  try {
    const r = await fetch(`${server}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', language: 'uz' },
      body: JSON.stringify({ login, password }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    const j = (await r.json().catch(() => null)) as any;
    if (r.ok && j?.data?.access_token) return { ok: true };
    if (r.status === 401) return { error: "BTS: login yoki parol noto'g'ri" };
    return { error: `BTS javobi: ${j?.message ?? r.status}` };
  } catch (e) {
    return { error: `BTS serveriga ulanib bo'lmadi (${(e as Error).message})` };
  }
}

export async function listShopOrdersAction() {
  const user = await requireRole(['admin', 'menejer', 'operator', 'kassir']);
  if (!user.tenantId) return [];
  const { tenantShopOrders } = await import('@/lib/shop-orders/server');
  return tenantShopOrders(user.tenantId);
}

export async function changeShopOrderAction(
  id: string,
  action: 'accept' | 'cancel' | 'ready' | 'shipped' | 'done' | 'taxi',
  opts: { reason?: string; taxiUrl?: string; fee?: number | null; taxiService?: string; track?: string } = {}
) {
  const user = await requireRole(['admin', 'menejer', 'operator', 'kassir']);
  if (!user.tenantId || !z.string().uuid().safeParse(id).success) return { error: 'Buyurtma topilmadi' };
  const { changeShopOrder } = await import('@/lib/shop-orders/server');
  const r = await changeShopOrder(user.tenantId, id, action, user.fullName || 'Xodim', {
    reason: typeof opts.reason === 'string' ? opts.reason : undefined,
    taxiUrl: typeof opts.taxiUrl === 'string' ? opts.taxiUrl : undefined,
    fee: typeof opts.fee === 'number' ? opts.fee : null,
    taxiService: typeof opts.taxiService === 'string' ? opts.taxiService.slice(0, 40) : undefined,
    track: typeof opts.track === 'string' ? opts.track.slice(0, 60) : undefined,
    actorId: user.id,
  });
  revalidatePath('/orders/bot');
  if ('error' in r) return { error: r.error };
  return { ok: true as const };
}

/** Sayt ichidagi jonli bildirishnoma: yangi (tasdiqlanmagan) bot buyurtmalari. */
export async function pendingShopOrdersAction() {
  const user = await requireRole(['admin', 'menejer', 'operator', 'kassir']).catch(() => null);
  if (!user?.tenantId) return { enabled: false, count: 0, latest: [] as { id: string; number: number; customer_name: string | null; total: number; created_at: string }[] };
  const { pendingShopOrders } = await import('@/lib/shop-orders/server');
  const [r, { data: cs }] = await Promise.all([
    pendingShopOrders(user.tenantId),
    createAdminClient(user.tenantId).from('company_settings').select('shop_orders_enabled').eq('tenant_id', user.tenantId).maybeSingle(),
  ]);
  return { enabled: (cs as { shop_orders_enabled?: boolean } | null)?.shop_orders_enabled === true || r.count > 0, ...r };
}
