'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { verifyInitData } from '@/lib/telegram/webapp';
import { getCustomerSummary, getMyQrDataUrl, getCustomerReceipt, getRegistrationState, completeRegistrationFromApp } from '@/lib/telegram/customers';

/**
 * Telegram Mini App orqali xodimni parolsiz tizimga kiritish:
 * initData tekshiriladi → chat bog'langan xodim topiladi → bir martalik
 * kirish kaliti (magic link token) qaytariladi, brauzer uni sessiyaga
 * almashtiradi.
 */
export async function tgStaffLoginAction(initData: string): Promise<{ tokenHash?: string; customer?: boolean; error?: string }> {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { error: "Telegram ma'lumoti tasdiqlanmadi. Botni qayta oching." };
  const db = createAdminClient();
  const { data: link } = await db
    .from('telegram_users')
    .select('employee_id, profiles!inner(is_active)')
    .eq('chat_id', tgUser.id)
    .eq('is_active', true)
    .maybeSingle();
  const employeeId = (link as any)?.employee_id as string | undefined;
  if (!employeeId || (link as any)?.profiles?.is_active === false) return { customer: true };

  const { data: u, error: uErr } = await db.auth.admin.getUserById(employeeId);
  if (uErr || !u?.user?.email) return { error: 'Xodim hisobi topilmadi' };
  const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email: u.user.email });
  if (error || !data?.properties?.hashed_token) return { error: error?.message ?? 'Kirish kaliti yaratilmadi' };
  return { tokenHash: data.properties.hashed_token };
}

/** Mijoz kabineti (Mini App): bonus, qarz va xaridlar. */
export async function tgCustomerPortalAction(initData: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser)
    return {
      error: "Telegram ma'lumoti tasdiqlanmadi",
      stores: [] as Awaited<ReturnType<typeof getCustomerSummary>>,
      name: '',
      qr: null as Awaited<ReturnType<typeof getMyQrDataUrl>>,
      reg: null as Awaited<ReturnType<typeof getRegistrationState>> | null,
    };
  const [stores, qr, reg, pend] = await Promise.all([
    getCustomerSummary(tgUser.id),
    getMyQrDataUrl(tgUser.id),
    getRegistrationState(tgUser.id),
    createAdminClient().from('tg_profiles').select('pending_cart').eq('chat_id', tgUser.id).maybeSingle(),
  ]);
  return { stores, name: qr?.name || tgUser.first_name || '', qr, reg, pendingCart: ((pend.data as any)?.pending_cart as string | null) ?? null };
}

/** Mini App: ro'yxatdan o'tishni yakunlash (ism, jins, tug'ilgan sana). */
export async function tgCompleteRegistrationAction(
  initData: string,
  input: { name: string; gender: 'erkak' | 'ayol' | null; birth: string | null }
): Promise<{ ok: true } | { error: string }> {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { error: 'auth' };
  return completeRegistrationFromApp(tgUser.id, input, (tgUser as any).username ?? null);
}

/** Mijoz kabineti: bitta xarid cheki. */
export async function tgCustomerReceiptAction(initData: string, orderId: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return null;
  return getCustomerReceipt(tgUser.id, orderId);
}

// =====================================================================
// MERKO DO'KONLARI KATALOGI (mijoz mini-ilovasi) — faqat onlayn do'koni yoqilganlar.
// =====================================================================
export type { PublicStore, PublicProduct } from '@/lib/store-page/public';

export async function tgStoresAction(initData: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { stores: [] as import('@/lib/store-page/public').PublicStore[], mine: [] as string[], error: "Telegram ma'lumoti tasdiqlanmadi" };
  const { onlineStores } = await import('@/lib/store-page/public');
  const db = createAdminClient();
  // Mijoz qaysi do'konlarning bazasida bor + qaysi do'kon sahifasidan kelgan → avval shular ko'rsatiladi
  const [stores, { data: links }, { data: prof }] = await Promise.all([
    onlineStores(),
    db.from('customer_telegram').select('tenant_id').eq('chat_id', tgUser.id),
    db.from('tg_profiles').select('origin_store').eq('chat_id', tgUser.id).maybeSingle(),
  ]);
  const tids = Array.from(new Set(((links ?? []) as { tenant_id: string }[]).map((l) => l.tenant_id)));
  const { data: ts } = tids.length ? await db.from('tenants').select('slug').in('id', tids) : { data: [] as any[] };
  const mine = new Set(((ts ?? []) as { slug: string }[]).map((t) => t.slug));
  const origin = (prof as any)?.origin_store as string | null;
  if (origin) mine.add(origin);
  return { stores, mine: stores.filter((s) => mine.has(s.slug)).map((s) => s.slug) };
}

/** Savat Mini App'ga yuklangach — kutilayotgan savat belgisi tozalanadi. */
export async function tgClearPendingCartAction(initData: string, token: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return;
  await createAdminClient()
    .from('tg_profiles')
    .update({ pending_cart: null })
    .eq('chat_id', tgUser.id)
    .eq('pending_cart', token);
}

export async function tgStoreCatalogAction(initData: string, slug: string, q: string, offset: number, filter: { category?: string | null; brand?: string | null } = {}) {
  type P = import('@/lib/store-page/public').PublicProduct;
  type S = import('@/lib/store-page/public').PublicStore;
  if (!verifyInitData(initData)) return { store: null as S | null, products: [] as P[], hasMore: false };
  const { storeBySlug, storeCatalog, storeFacets } = await import('@/lib/store-page/public');
  const row = await storeBySlug(slug);
  if (!row || !row.online) return { store: null as S | null, products: [] as P[], hasMore: false };
  const { tenantId, ...store } = row;
  const { shopConfig } = await import('@/lib/shop-orders/server');
  const f = { category: typeof filter?.category === 'string' ? filter.category.slice(0, 120) : null, brand: typeof filter?.brand === 'string' ? filter.brand.slice(0, 120) : null };
  const [{ products, hasMore }, cfg, facets] = await Promise.all([
    storeCatalog(tenantId, q, offset, 40, f),
    offset ? Promise.resolve(undefined) : shopConfig(tenantId),
    offset ? Promise.resolve(undefined) : storeFacets(tenantId),
  ]);
  // Mijozga faqat ommaviy sozlamalar: pochta API login/paroli kabi maxfiy ma'lumotlar yuborilmaydi
  const publicCfg = cfg ? (({ bts: _bts, ...rest }) => ({ ...rest, btsConnected: !!_bts }))(cfg) : cfg;
  return { store: store as S | null, products, hasMore, orders: publicCfg, facets };
}

// =====================================================================
// 🛒 BOT ORQALI BUYURTMA (savat → kartaga o'tkazma + chek)
// =====================================================================

export async function tgPlaceShopOrderAction(
  initData: string,
  slug: string,
  input: {
    items: { id: string; qty: number }[];
    method: 'pickup' | 'delivery' | 'post';
    pay: 'card' | 'cash';
    region?: string;
    district?: string;
    postService?: string;
    postDoor?: boolean;
    lat: number | null;
    lng: number | null;
    address: string;
    comment: string;
    extraPhone?: string;
    receipt: string;
    receipts?: string[];
  }
): Promise<{ ok: true; number: number } | { error: string }> {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { error: "Telegram ma'lumoti tasdiqlanmadi. Botni qayta oching." };
  const { storeBySlug } = await import('@/lib/store-page/public');
  const row = await storeBySlug(slug);
  if (!row || !row.online) return { error: "Do'kon topilmadi" };
  const { placeShopOrder } = await import('@/lib/shop-orders/server');
  try {
    return await placeShopOrder(tgUser.id, row.tenantId, row.name, {
      items: Array.isArray(input.items) ? input.items : [],
      method: input.method === 'delivery' ? 'delivery' : input.method === 'post' ? 'post' : 'pickup',
      region: String(input.region ?? '').slice(0, 60),
      district: String(input.district ?? '').slice(0, 60),
      postService: String(input.postService ?? '').slice(0, 40),
      postDoor: input.postDoor === true,
      pay: input.pay === 'cash' ? 'cash' : 'card',
      lat: typeof input.lat === 'number' ? input.lat : null,
      lng: typeof input.lng === 'number' ? input.lng : null,
      address: String(input.address ?? ''),
      comment: String(input.comment ?? ''),
      extraPhone: String(input.extraPhone ?? ''),
      receipt: String(input.receipt ?? ''),
      receipts: Array.isArray(input.receipts) ? input.receipts.map(String).slice(0, 3) : undefined,
    });
  } catch (e) {
    console.error('[tgPlaceShopOrder]', e);
    return { error: "Buyurtma yuborilmadi — qayta urinib ko'ring" };
  }
}

/** Viloyatga pochta: tanlangan manzilgacha pochtalar va narxlari. */
export async function tgPostQuotesAction(initData: string, slug: string, region: string, district: string, count: number, door = false) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { error: "Telegram ma'lumoti tasdiqlanmadi" as const };
  const { storeBySlug } = await import('@/lib/store-page/public');
  const row = await storeBySlug(slug);
  if (!row) return { error: "Do'kon topilmadi" as const };
  const { shopConfig, shopPostQuotes } = await import('@/lib/shop-orders/server');
  const cfg = await shopConfig(row.tenantId);
  if (!cfg) return { error: "Do'kon buyurtma qabul qilmaydi" as const };
  const quotes = await shopPostQuotes(cfg, String(region).slice(0, 60), String(district).slice(0, 60), Math.min(200, Math.max(1, Math.floor(Number(count) || 1))), door === true);
  return { quotes };
}

export async function tgMyShopOrdersAction(initData: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return [];
  const { myShopOrders } = await import('@/lib/shop-orders/server');
  return myShopOrders(tgUser.id);
}

export async function tgShopOrderReceivedAction(initData: string, id: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { error: "Telegram orqali oching" };
  const { customerReceivedOrder } = await import('@/lib/shop-orders/server');
  return customerReceivedOrder(tgUser.id, id, [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' '));
}
