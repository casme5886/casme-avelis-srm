import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { callTelegramApi, sendTelegramMessage, answerCallbackQuery } from '@/lib/telegram/client';
import { getR2PublicUrl } from '@/lib/utils/r2-client';
import { moduleOn } from '@/lib/tenant/plans';
import { deliveryQuote, type FeeRule } from '@/lib/shop-orders/fee';
import { normTaxi } from '@/lib/shop-orders/taxi';
import { CANCEL_REASONS } from '@/lib/shop-orders/reasons';
import { appUrl } from '@/lib/config/app-url';

/**
 * 🛒 Telegram bot orqali buyurtmalar (Merko mijozlar mini-ilovasi).
 *
 * Oqim: mijoz savatni to'ldiradi → olib ketish/yetkazishni tanlaydi →
 * do'kon kartasiga o'tkazadi va chek suratini yuklaydi → buyurtma «new».
 * Do'kon xodimlariga (admin/menejer/operator/kassir) chek bilan xabar boradi:
 *   ✅ Qabul qilish → Merko'da sotuv yaratiladi (qoldiq kamayadi, to'lov «karta»)
 *   ❌ Bekor qilish → mijozga xabar (pul qaytarish do'kon bilan kelishiladi)
 * Keyin: 📦 Tayyor (olib ketish) / 🚚 Yo'lga chiqdi (yetkazish) → ✅ Topshirildi.
 * Har bir bosqichda mijozga botdan xabar boradi.
 */

export type ShopConfig = FeeRule & {
  pickup: boolean;
  delivery: boolean;
  note: string | null;
  /** Kartaga o'tkazma (chek bilan). Bo'sh — karta o'chirilgan. */
  card: string;
  cardName: string | null;
  cash: boolean;
  /** Viloyatlarga pochta orqali */
  post: boolean;
  postServices: string[];
  postFee: number;
  /** Pochtada olganda to'lash (naqd) */
  postCod: boolean;
  /** Pochtaga qayerdan topshiriladi (narx hisobi uchun) */
  postFrom: { region: string; district: string } | null;
  /** Narxi avtomatik hisoblanmaydigan pochtalar uchun taxminiy muddat */
  postManualDays: string;
  /** Bitta mahsulotning o'rtacha og'irligi, gramm */
  itemGrams: number;
  /** BTS Express rasmiy API (login/parol do'konniki) */
  bts: { login: string; password: string; server: string } | null;
};

export type ShopOrderItem = { id: string; name: string; price: number; qty: number; image: string | null };

export type ShopOrderStatus = 'new' | 'accepted' | 'ready' | 'shipped' | 'done' | 'cancelled';

export type ShopOrder = {
  id: string;
  tenant_id: string;
  number: number;
  chat_id: number;
  customer_id: string | null;
  customer_name: string | null;
  phone: string | null;
  extra_phone: string | null;
  items: ShopOrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  method: 'pickup' | 'delivery' | 'post';
  pay_method: 'card' | 'cash';
  region: string | null;
  district: string | null;
  post_track: string | null;
  post_door: boolean;
  /** Taksi narxi — mijoz haydovchiga o'zi to'laydi (buyurtma summasiga kirmaydi) */
  taxi_fee: number | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  taxi_url: string | null;
  taxi_service: string | null;
  distance_km: number | null;
  comment: string | null;
  receipt_path: string | null;
  receipt_paths: string[] | null;
  status: ShopOrderStatus;
  order_id: string | null;
  cancel_reason: string | null;
  staff_msgs: { chat: number; msg: number }[];
  handled_by: string | null;
  created_at: string;
  updated_at: string;
};

export const SHOP_STATUS_LABEL: Record<ShopOrderStatus, string> = {
  new: '⏳ Tasdiqlash kutilmoqda',
  accepted: "🧺 Yig'ilmoqda",
  ready: '📦 Tayyor — olib ketish mumkin',
  shipped: '🚚 Yetkazilmoqda',
  done: '🎉 Topshirildi',
  cancelled: '❌ Bekor qilindi',
};

export const PAY_LABEL = { card: '💳 Karta (o\'tkazma)', cash: '💵 Naqd' } as const;

const mapsLink = (lat: number, lng: number) => `https://yandex.uz/maps/?pt=${lng},${lat}&z=17&l=map`;

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Do'konning bot buyurtmalari sozlamasi (yoqilmagan yoki tarifda yo'q bo'lsa — null). */
export async function shopConfig(tenantId: string): Promise<ShopConfig | null> {
  const db = createAdminClient(tenantId);
  const [{ data: t }, { data: c }] = await Promise.all([
    db.from('tenants').select('modules, status').eq('id', tenantId).maybeSingle(),
    db
      .from('company_settings')
      .select('*')
      .eq('tenant_id', tenantId)
      .maybeSingle(),
  ]);
  const tt = t as { modules?: Record<string, boolean>; status?: string } | null;
  const cs = c as Record<string, any> | null;
  if (!tt || tt.status !== 'active' || !moduleOn(tt.modules, 'online_orders')) return null;
  if (!cs?.shop_orders_enabled) return null;
  const pickup = cs.shop_pickup !== false;
  const delivery = cs.shop_delivery === true;
  const postServices = ((cs.shop_post_services ?? []) as string[]).filter(Boolean);
  const post = cs.shop_post === true && postServices.length > 0;
  if (!pickup && !delivery && !post) return null;
  const card = cs.shop_pay_card !== false && String(cs.shop_card ?? '').replace(/\D/g, '').length >= 16 ? String(cs.shop_card) : '';
  const cash = cs.shop_pay_cash !== false;
  if (!card && !cash) return null;
  return {
    pickup,
    delivery,
    fee: Number(cs.shop_delivery_fee ?? 0) || 0,
    baseKm: Number(cs.shop_delivery_base_km ?? 0) || 0,
    perKm: Number(cs.shop_delivery_per_km ?? 0) || 0,
    maxKm: Number(cs.shop_delivery_max_km ?? 0) || 0,
    storeLat: cs.geo_lat != null ? Number(cs.geo_lat) : null,
    storeLng: cs.geo_lng != null ? Number(cs.geo_lng) : null,
    note: cs.shop_delivery_note ?? null,
    card,
    cardName: card ? (cs.shop_card_name ?? null) : null,
    cash,
    post: post && (!!card || cs.shop_post_cod === true),
    postServices,
    postFee: Number(cs.shop_post_fee ?? 0) || 0,
    postCod: cs.shop_post_cod === true,
    postFrom: cs.shop_post_from_region && cs.shop_post_from_district ? { region: String(cs.shop_post_from_region), district: String(cs.shop_post_from_district) } : null,
    itemGrams: Math.max(10, Number(cs.shop_post_item_grams ?? 150) || 150),
    postManualDays: String(cs.shop_post_manual_days ?? '').trim() || '1–3 kun',
    bts: await (async () => {
      if (!cs.bts_login || !cs.bts_password_enc) return null;
      const { decryptSecret } = await import('@/lib/crypto/secret');
      const password = decryptSecret(cs.bts_password_enc);
      return password ? { login: String(cs.bts_login), password, server: String(cs.bts_server || 'https://apitest.bts.uz:28345').replace(/\/+$/, '') } : null;
    })(),
  };
}

async function tgProfile(chatId: number) {
  const { data } = await createAdminClient().from('tg_profiles').select('full_name, phone, step').eq('chat_id', chatId).maybeSingle();
  return data as { full_name: string | null; phone: string | null; step: string } | null;
}

/** Mijozni do'kon bazasida topadi (bot bog'lanishi yoki telefon bo'yicha), bo'lmasa yaratadi. */
async function ensureCustomer(tenantId: string, chatId: number, name: string | null, phone: string | null): Promise<string | null> {
  const db = createAdminClient(tenantId);
  const { data: link } = await db.from('customer_telegram').select('customer_id').eq('tenant_id', tenantId).eq('chat_id', chatId).limit(1).maybeSingle();
  if (link) return (link as any).customer_id as string;
  const tail = (phone ?? '').replace(/\D/g, '').slice(-9);
  if (tail.length < 9) return null;
  let id: string | null = null;
  const { data: c } = await db.from('customers').select('id').eq('tenant_id', tenantId).is('deleted_at', null).like('phone', `%${tail}`).limit(1).maybeSingle();
  if (c) id = (c as any).id;
  else {
    const { data: nc } = await db
      .from('customers')
      .insert({ tenant_id: tenantId, full_name: name || `+998${tail}`, phone: `+998${tail}`, source: 'telegram' } as any)
      .select('id')
      .single();
    id = (nc as any)?.id ?? null;
  }
  if (id) await db.from('customer_telegram').upsert({ tenant_id: tenantId, customer_id: id, chat_id: chatId } as any, { onConflict: 'customer_id,chat_id' });
  return id;
}

/** Viloyatga: do'kon tanlagan pochtalar narxi (mijoz tanlagan manzilgacha). */
export async function shopPostQuotes(cfg: ShopConfig, region: string, district: string, count: number, door = false) {
  const { postQuotes } = await import('@/lib/shop-orders/post-rates');
  const { isUzRegion } = await import('@/lib/uz-regions');
  if (!cfg.post || !isUzRegion(region, district)) return [];
  const from = cfg.postFrom && isUzRegion(cfg.postFrom.region, cfg.postFrom.district) ? cfg.postFrom : null;
  const grams = Math.max(1, count) * cfg.itemGrams;
  if (!from) return cfg.postServices.map((s) => ({ service: s, price: cfg.postFee > 0 ? cfg.postFee : null, days: cfg.postManualDays, auto: false, door: false }));
  const list = await postQuotes(cfg.postServices, from, { region, district }, grams, cfg.postFee, door, { bts: cfg.bts });
  return list.map((q) => (q.auto ? q : { ...q, days: cfg.postManualDays }));
}

// ---------------------------------------------------------------------
// Mijoz: buyurtma berish
// ---------------------------------------------------------------------

export async function placeShopOrder(
  chatId: number,
  tenantId: string,
  storeName: string,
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
  const cfg = await shopConfig(tenantId);
  const p2 = (input.extraPhone ?? '').replace(/\D/g, '');
  if (p2 && (p2.length < 9 || p2.length > 15)) return { error: "Qo'shimcha telefon raqami noto'g'ri" };
  const extraPhone = p2 ? (p2.length === 9 ? `+998${p2}` : `+${p2}`) : null;
  if (!cfg) return { error: "Bu do'kon hozircha bot orqali buyurtma qabul qilmaydi" };
  if (input.method === 'pickup' && !cfg.pickup) return { error: "Olib ketish mavjud emas" };
  if (input.method === 'delivery' && !cfg.delivery) return { error: 'Yetkazib berish mavjud emas' };
  if (input.method === 'post' && !cfg.post) return { error: 'Viloyatlarga yuborish mavjud emas' };
  if (input.method === 'post' && input.pay === 'cash' && !cfg.postCod) return { error: "Viloyatga buyurtmada to'lov faqat kartaga o'tkazma orqali" };
  const { isUzRegion } = await import('@/lib/uz-regions');
  const region = (input.region ?? '').trim();
  const district = (input.district ?? '').trim();
  const postService = (input.postService ?? '').trim();
  if (input.method === 'post') {
    if (!isUzRegion(region, district)) return { error: 'Viloyat va tumanni tanlang' };
    if (!cfg.postServices.includes(postService)) return { error: 'Pochtani tanlang' };
  }
  if (input.pay === 'card' && !cfg.card) return { error: "Karta orqali to'lov mavjud emas" };
  if (input.pay === 'cash' && input.method !== 'post' && !cfg.cash) return { error: "Naqd to'lov mavjud emas" };
  const address = input.address.trim().slice(0, 300);
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);
  if (input.method === 'delivery' && !hasGeo) return { error: 'Yetkazish joyini xaritada tasdiqlang' };

  const prof = await tgProfile(chatId);
  if (!prof || prof.step !== 'done' || !prof.phone) return { error: "Avval botda ro'yxatdan o'ting" };

  // Bir vaqtda juda ko'p ochiq buyurtma bo'lmasin (spamga qarshi)
  const db = createAdminClient(tenantId);
  const { count: openCount } = await db
    .from('shop_orders')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('chat_id', chatId)
    .eq('status', 'new');
  if ((openCount ?? 0) >= 3) return { error: "Oldingi buyurtmalaringiz hali tekshirilmoqda — biroz kuting" };

  // Savat: narx va qoldiq bazadan olinadi (mijoz yuborgan narxga ishonilmaydi)
  const want = new Map<string, number>();
  for (const it of input.items.slice(0, 60)) {
    const q = Math.floor(Number(it.qty));
    if (!/^[0-9a-f-]{36}$/i.test(it.id) || !(q > 0)) continue;
    want.set(it.id, Math.min(999, (want.get(it.id) ?? 0) + q));
  }
  if (!want.size) return { error: "Savat bo'sh" };
  const ids = [...want.keys()];
  const [{ data: prods }, { data: stock }, { data: imgs }] = await Promise.all([
    db.from('products').select('id, name_i18n, sale_price, is_active, deleted_at, is_variant_parent, online_hidden, moderation_hidden').eq('tenant_id', tenantId).in('id', ids),
    db.from('warehouse_stock').select('product_id, total_quantity, reserved_quantity').eq('tenant_id', tenantId).in('product_id', ids),
    db
      .from('product_images')
      .select('product_id, path_thumb_medium, path_thumb_small, storage_path, is_cover, display_order')
      .in('product_id', ids)
      .is('deleted_at', null)
      .order('is_cover', { ascending: false })
      .order('display_order'),
  ]);
  const imgOf = new Map<string, string>();
  for (const im of (imgs ?? []) as any[]) {
    const path = im.path_thumb_medium || im.path_thumb_small || im.storage_path;
    if (path && !imgOf.has(im.product_id)) imgOf.set(im.product_id, path);
  }
  const nameOf = (p: any) => String(p.name_i18n?.uz || p.name_i18n?.ru || 'Mahsulot');
  const avail = new Map<string, number>();
  for (const s of (stock ?? []) as any[]) avail.set(s.product_id, (avail.get(s.product_id) ?? 0) + Number(s.total_quantity ?? 0) - Number(s.reserved_quantity ?? 0));
  const items: ShopOrderItem[] = [];
  for (const [id, qty] of want) {
    const p = ((prods ?? []) as any[]).find((x) => x.id === id);
    if (!p || p.deleted_at || p.is_active === false || p.is_variant_parent) return { error: 'Savatdagi mahsulotlardan biri endi sotuvda yo\'q' };
    if (p.online_hidden || p.moderation_hidden || !(Number(p.sale_price) > 0))
      return { error: `«${nameOf(p)}» faqat do'konda sotiladi — savatdan olib tashlang` };
    const left = avail.get(id) ?? 0;
    if (left < qty) return { error: `«${nameOf(p)}» — omborda ${Math.max(0, Math.floor(left))} ta qoldi` };
    const img = imgOf.get(id);
    items.push({ id, name: nameOf(p), price: Number(p.sale_price), qty, image: img ? getR2PublicUrl(img) : null });
  }
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  let fee = 0;
  let postDoor = false;
  let distanceKm: number | null = null;
  if (input.method === 'delivery') {
    const q = deliveryQuote(cfg, lat, lng);
    if ('error' in q) return { error: q.error };
    fee = q.fee;
    distanceKm = q.km;
  }
  if (input.method === 'post') {
    // Pochta narxi serverda qayta hisoblanadi (mijoz yuborgan narxga ishonilmaydi)
    const qs = await shopPostQuotes(cfg, region, district, items.reduce((s, i) => s + i.qty, 0), !!input.postDoor);
    const q = qs.find((x) => x.service === postService);
    if (!q) return { error: `${postService} bu manzilga yetkazmaydi — boshqa pochtani tanlang` };
    fee = q.price ?? 0;
    postDoor = q.door;
  }

  // Chek suratlari (faqat karta orqali to'lovda, 3 tagacha) — uy serveridagi yopiq omborga
  const paths: string[] = [];
  if (input.pay === 'card') {
    const list = (input.receipts?.length ? input.receipts : [input.receipt]).filter(Boolean).slice(0, 3);
    if (!list.length) return { error: 'Chek suratini yuklang' };
    const { saveReceipt } = await import('@/lib/shop-orders/receipts');
    for (const raw of list) {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
      if (!m) return { error: 'Chek suratini yuklang' };
      if (m[2].length > 4_000_000) return { error: 'Surat juda katta' };
      const up = await saveReceipt(tenantId, Buffer.from(m[2], 'base64'), m[1]);
      if ('error' in up) return { error: "Chekni saqlab bo'lmadi — qayta urinib ko'ring" };
      paths.push(up.path);
    }
  }
  const path = paths[0] ?? null;

  const customerId = await ensureCustomer(tenantId, chatId, prof.full_name, prof.phone);

  let order: ShopOrder | null = null;
  for (let attempt = 0; attempt < 3 && !order; attempt++) {
    const { data: last } = await db.from('shop_orders').select('number').eq('tenant_id', tenantId).order('number', { ascending: false }).limit(1).maybeSingle();
    const number = Number((last as any)?.number ?? 0) + 1;
    const { data, error } = await db
      .from('shop_orders')
      .insert({
        tenant_id: tenantId,
        number,
        chat_id: chatId,
        customer_id: customerId,
        customer_name: prof.full_name,
        phone: prof.phone,
        items,
        subtotal,
        delivery_fee: fee,
        total: subtotal + fee,
        method: input.method,
        pay_method: input.pay,
        lat: input.method === 'delivery' ? lat : null,
        lng: input.method === 'delivery' ? lng : null,
        address: input.method !== 'pickup' ? address || null : null,
        region: input.method === 'post' ? region : null,
        district: input.method === 'post' ? district : null,
        taxi_service: input.method === 'post' ? postService : null,
        post_door: input.method === 'post' ? postDoor : false,
        distance_km: distanceKm,
        extra_phone: extraPhone,
        comment: input.comment.trim().slice(0, 500) || null,
        receipt_path: path,
        receipt_paths: paths,
      } as any)
      .select('*')
      .single();
    if (data) order = data as ShopOrder;
    else if (error && !/duplicate|unique/i.test(error.message)) return { error: error.message };
  }
  if (!order) return { error: "Buyurtmani saqlab bo'lmadi — qayta urinib ko'ring" };

  await notifyStaffNew(order, storeName).catch((e) => console.error('[shop-orders] staff notify', e));
  // Merko saytidagi 🔔 bildirishnomalar
  await db
    .from('notifications')
    .insert({
      type: 'new_order',
      channel: 'dashboard',
      title: `🛒 Telegram buyurtma #${order.number} — ${order.customer_name ?? 'Mijoz'}, ${fmt(order.total)} so'm`,
      payload: { href: '/orders/bot', shop_order_id: order.id },
      tenant_id: tenantId,
    } as any)
    .then(({ error }) => error && console.error('[shop-orders] notification', error.message));
  // Bot «bosh sahifasi»: QR ostida endi buyurtma ma'lumoti va «Buyurtmalarim» tugmasi
  await refreshHome(chatId);
  return { ok: true, number: order.number };
}

function itemsText(o: ShopOrder) {
  return o.items.map((i) => `• ${esc(i.name)} × ${i.qty} = ${fmt(i.price * i.qty)}`).join('\n');
}

// ---------------------------------------------------------------------
// Xodimlar: bildirishnoma va tugmalar
// ---------------------------------------------------------------------

const STAFF_ROLES = ['admin', 'menejer', 'operator', 'kassir'];

async function staffChats(tenantId: string): Promise<number[]> {
  const { data } = await createAdminClient(tenantId)
    .from('telegram_users')
    .select('chat_id, profiles!inner(role, is_active, tenant_id)')
    .eq('is_active', true)
    .eq('profiles.is_active', true)
    .eq('profiles.tenant_id', tenantId)
    .in('profiles.role', STAFF_ROLES);
  return [...new Set(((data ?? []) as any[]).map((r) => Number(r.chat_id)))];
}

async function staffName(tenantId: string, chatId: number): Promise<{ id: string; name: string } | null> {
  const { data } = await createAdminClient(tenantId)
    .from('telegram_users')
    .select('profiles!inner(id, full_name, role, is_active, tenant_id)')
    .eq('chat_id', chatId)
    .eq('is_active', true)
    .eq('profiles.tenant_id', tenantId)
    .eq('profiles.is_active', true)
    .in('profiles.role', STAFF_ROLES)
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const pr = (data as any).profiles;
  return { id: String(pr?.id), name: String(pr?.full_name ?? 'Xodim') };
}

/** Sotuvni kim nomidan yozamiz: tasdiqlagan xodim; bo'lmasa — biznesning faol bosh admini. */
export async function tenantActorId(tenantId: string, preferred?: string | null): Promise<string | null> {
  const db = createAdminClient(tenantId);
  if (preferred) {
    const { data } = await db.from('profiles').select('id').eq('id', preferred).eq('tenant_id', tenantId).eq('is_active', true).maybeSingle();
    if (data) return preferred;
  }
  const { data } = await db
    .from('profiles')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .eq('role', 'admin')
    .order('created_at')
    .limit(1)
    .maybeSingle();
  return ((data as any)?.id as string) ?? null;
}

function staffCaption(o: ShopOrder, storeName: string) {
  const L = [
    `🛒 <b>Bot buyurtmasi #${o.number}</b> · ${esc(storeName)}`,
    '',
    `👤 ${esc(o.customer_name ?? 'Mijoz')}${o.phone ? ` · ${esc(o.phone)}` : ''}${o.extra_phone ? `\n📞 Qo'shimcha: ${esc(o.extra_phone)}` : ''}`,
    o.method === 'post'
      ? `📮 Pochta: <b>${esc(o.taxi_service ?? '')}</b> · ${o.post_door ? '🏠 uygacha' : 'punktgacha'}\n📍 ${esc(o.region ?? '')}, ${esc(o.district ?? '')}${o.address ? `\n🏠 ${esc(o.address)}` : ''}${o.post_track ? `\n🔢 Trek: <code>${esc(o.post_track)}</code>` : ''}`
      : o.method === 'delivery'
      ? `🚚 Yetkazish${o.distance_km != null ? ` · ~${Number(o.distance_km)} km` : ''}${o.lat != null && o.lng != null ? ` · <a href="${mapsLink(Number(o.lat), Number(o.lng))}">📍 xaritada</a>` : ''}${o.address ? `\n🏠 ${esc(o.address)}` : ''}`
      : "🏪 Do'kondan olib ketadi",
    '',
    itemsText(o),
    '',
    o.delivery_fee > 0 ? `Mahsulotlar: ${fmt(o.subtotal)} · ${o.method === 'post' ? 'Pochta' : 'Yetkazish'}: ${fmt(o.delivery_fee)}` : '',
    o.pay_method === 'card'
      ? `💳 Kartaga o'tkazma: <b>${fmt(o.total)} so'm</b> (chek ilova)`
      : `💵 Naqd: <b>${fmt(o.total)} so'm</b> — ${o.method === 'post' ? 'pochtada olganda (nalojka)' : 'topshirishda olinadi'}`,
    o.taxi_fee ? `🚕 Taksi narxi: ${fmt(Number(o.taxi_fee))} so'm (mijoz haydovchiga o'zi to'laydi)` : '',
    o.method !== 'post' && (o.taxi_url || o.taxi_service) ? `🚕 ${o.taxi_service ? esc(o.taxi_service) : 'Taksi'}${o.taxi_url ? ` · <a href="${esc(o.taxi_url)}">kuzatish</a>` : ''}` : '',
    o.comment ? `💬 ${esc(o.comment)}` : '',
    '',
    `Holat: <b>${SHOP_STATUS_LABEL[o.status]}</b>${o.handled_by ? ` · ${esc(o.handled_by)}` : ''}`,
    o.status === 'cancelled' && o.cancel_reason ? `Sabab: ${esc(o.cancel_reason)}` : '',
  ];
  return L.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').slice(0, 1020);
}

function staffKeyboard(o: ShopOrder) {
  const b = (text: string, a: string) => ({ text, callback_data: `so:${a}:${o.id}` });
  if (o.status === 'new') return { inline_keyboard: [[b('✅ Qabul qilish', 'a'), b('❌ Bekor qilish', 'x')]] };
  if (o.status === 'accepted')
    return {
      inline_keyboard: [[o.method === 'post' ? b('📮 Pochtaga topshirildi', 's') : o.method === 'delivery' ? b('🚚 Yetkazishga berish', 's') : b('📦 Tayyor', 'r')]],
    };
  if (o.status === 'shipped' && o.method === 'post') return { inline_keyboard: [[b('✅ Mijoz oldi', 'd')]] };
  if (o.status === 'shipped') return { inline_keyboard: [[b('✅ Mijozga yetkazildi', 'd')]] };
  if (o.status === 'ready') return { inline_keyboard: [[b('✅ Topshirildi', 'd')]] };
  return { inline_keyboard: [] as unknown[] };
}

async function storeTitle(tenantId: string) {
  const db = createAdminClient(tenantId);
  const [{ data: c }, { data: t }] = await Promise.all([
    db.from('company_settings').select('company_name').eq('tenant_id', tenantId).maybeSingle(),
    db.from('tenants').select('name').eq('id', tenantId).maybeSingle(),
  ]);
  return String((c as any)?.company_name || (t as any)?.name || "Do'kon");
}

async function notifyStaffNew(o: ShopOrder, storeName: string) {
  const chats = await staffChats(o.tenant_id);
  if (!chats.length) return;
  // Chek bo'lsa — chek fayli (uy serveridan, ochiq havolasiz), bo'lmasa (naqd) — birinchi mahsulot surati
  const { readReceipt, sendTelegramPhotoBytes } = await import('@/lib/shop-orders/receipts');
  const receiptPaths = o.receipt_paths?.length ? o.receipt_paths : o.receipt_path ? [o.receipt_path] : [];
  const files = (await Promise.all(receiptPaths.map((pth) => readReceipt(pth)))).filter((x): x is { bytes: Buffer; mime: string } => !!x);
  const photo = files.length ? null : (o.items.find((i) => i.image)?.image ?? null);
  const msgs: { chat: number; msg: number }[] = [];
  for (const chat of chats) {
    if (files.length) {
      // Qo'shimcha cheklar — alohida suratlar, asosiysi (tugmalar bilan) oxirida
      for (const f of files.slice(1)) await sendTelegramPhotoBytes(chat, f);
      const id = await sendTelegramPhotoBytes(chat, files[0], staffCaption(o, storeName), staffKeyboard(o));
      if (id) msgs.push({ chat, msg: id });
      continue;
    }
    const r = photo
      ? await callTelegramApi<{ message_id: number }>('sendPhoto', {
          chat_id: chat,
          photo,
          caption: staffCaption(o, storeName),
          parse_mode: 'HTML',
          reply_markup: staffKeyboard(o),
        })
      : await sendTelegramMessage(chat, staffCaption(o, storeName), { replyMarkup: staffKeyboard(o) });
    if (r.ok) msgs.push({ chat, msg: Number((r.result as any)?.message_id) });
  }
  const valid = msgs.filter((m) => m.msg);
  if (valid.length) await createAdminClient(o.tenant_id).from('shop_orders').update({ staff_msgs: valid } as any).eq('id', o.id);
}

async function refreshStaffMessages(o: ShopOrder) {
  const storeName = await storeTitle(o.tenant_id);
  for (const m of o.staff_msgs ?? []) {
    const body = { chat_id: m.chat, message_id: m.msg, parse_mode: 'HTML', reply_markup: staffKeyboard(o) };
    const r = await callTelegramApi('editMessageCaption', { ...body, caption: staffCaption(o, storeName) });
    if (!r.ok) await callTelegramApi('editMessageText', { ...body, text: staffCaption(o, storeName) }).catch(() => null);
  }
}

// ---------------------------------------------------------------------
// Holatni o'zgartirish (bot tugmasi yoki Merko paneli)
// ---------------------------------------------------------------------

export type ShopAction = 'accept' | 'cancel' | 'ready' | 'shipped' | 'done' | 'taxi';

const NEXT: Record<ShopAction, { from: ShopOrderStatus[]; to: ShopOrderStatus }> = {
  accept: { from: ['new'], to: 'accepted' },
  // Tasdiqlangandan keyin sotuv yaratilgan — bekor qilish o'rniga tranzaksiyadan «Qaytarish» qilinadi
  cancel: { from: ['new'], to: 'cancelled' },
  ready: { from: ['accepted'], to: 'ready' },
  shipped: { from: ['accepted'], to: 'shipped' },
  done: { from: ['accepted', 'ready', 'shipped'], to: 'done' },
  taxi: { from: ['shipped'], to: 'shipped' },
};

/** Taksi havolasi: faqat https, uzunligi cheklangan. */
function cleanUrl(u: string | undefined): string | null {
  const v = (u ?? '').trim();
  if (!v) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export async function changeShopOrder(
  tenantId: string,
  id: string,
  action: ShopAction,
  actor: string,
  opts: { reason?: string; taxiUrl?: string; fee?: number | null; taxiService?: string; track?: string; actorId?: string | null } = {}
): Promise<{ ok: true; order: ShopOrder } | { error: string }> {
  const reason = opts.reason;
  const db = createAdminClient(tenantId);
  const { data } = await db.from('shop_orders').select('*').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  const o = data as ShopOrder | null;
  if (!o) return { error: 'Buyurtma topilmadi' };
  const step = NEXT[action];
  if (!step.from.includes(o.status)) return { error: `Buyurtma allaqachon: ${SHOP_STATUS_LABEL[o.status]}` };

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = { status: step.to, handled_by: actor, updated_at: nowIso };
  // Mijoz sahifasi uchun: har bir holat qachon bo'lgani
  if (step.to !== o.status) patch.status_log = { ...(((o as any).status_log as Record<string, string> | null) ?? {}), [step.to]: nowIso };

  if (action === 'accept') {
    // Merko'da sotuv: qoldiq kamayadi, to'lov — karta (o'tkazma)
    const cashier = await tenantActorId(tenantId, opts.actorId);
    if (!cashier) return { error: "Faol xodim topilmadi — sotuvni yozib bo'lmadi" };
    const { data: created, error } = await db.rpc('create_order_core' as any, {
      p_channel: 'api',
      p_cashier_id: cashier,
      p_items: o.items.map((i) => ({ product_id: i.id, quantity: i.qty })),
      p_payments: [{ payment_type: o.pay_method === 'cash' ? 'naqd' : 'karta', amount: o.subtotal }],
      p_customer_id: o.customer_id,
      p_discount_amount: 0,
      p_external_order_id: `tg-${o.id}`,
      p_raw_webhook_payload: { source: 'telegram', shop_order: o.number },
      p_immediate_fulfillment: true,
      p_delivery_address: o.address,
      p_comment: `Telegram buyurtma #${o.number}${o.delivery_fee > 0 ? ` · yetkazish ${fmt(o.delivery_fee)} so'm` : ''}${o.comment ? ` · ${o.comment}` : ''}`.slice(0, 900),
      p_bonus_redeem_amount: 0,
    } as any);
    if (error) {
      const msg = error.message || '';
      return { error: /yetarli|insufficient|remaining|available/i.test(msg) ? "Omborda yetarli mahsulot yo'q — qoldiqni tekshiring" : msg };
    }
    const row = Array.isArray(created) ? created[0] : created;
    patch.order_id = (row as any)?.id ?? (row as any)?.out_order_id ?? null;
  }
  if (action === 'cancel') patch.cancel_reason = (reason ?? '').slice(0, 200) || null;
  if (o.method === 'post' && (action === 'shipped' || action === 'taxi')) {
    if (opts.track !== undefined) patch.post_track = opts.track.trim().slice(0, 60) || null;
    if (opts.taxiService?.trim()) patch.taxi_service = opts.taxiService.trim().slice(0, 40);
    if (opts.fee != null && Number.isFinite(opts.fee) && opts.fee >= 0) {
      patch.delivery_fee = Math.round(opts.fee);
      patch.total = Number(o.subtotal) + Math.round(opts.fee);
    }
  } else if (action === 'shipped' || action === 'taxi') {
    if (opts.taxiUrl !== undefined) {
      const url = cleanUrl(opts.taxiUrl);
      if (opts.taxiUrl.trim() && !url) return { error: "Taksi havolasi noto'g'ri" };
      patch.taxi_url = url;
    }
    if (opts.taxiService !== undefined) patch.taxi_service = opts.taxiService.trim() || null;
    else if (action === 'shipped') {
      // Botdagi tugma: to'lov turiga qarab sozlamadagi taksi (karta — Yandex Go, naqd — Millennium)
      const { data: cs } = await db.from('company_settings').select('shop_taxi').eq('tenant_id', tenantId).maybeSingle();
      patch.taxi_service = normTaxi((cs as any)?.shop_taxi)[o.pay_method === 'cash' ? 'cash' : 'card'][0] ?? null;
    }
    // Taksi narxi — alohida: mijoz haydovchiga o'zi to'laydi, buyurtma summasi o'zgarmaydi
    if (opts.fee !== undefined) patch.taxi_fee = opts.fee != null && Number.isFinite(opts.fee) && opts.fee > 0 ? Math.round(opts.fee) : null;
  }

  const { data: upd, error: uErr } = await db.from('shop_orders').update(patch as any).eq('id', o.id).eq('status', o.status).select('*').maybeSingle();
  if (uErr) return { error: uErr.message };
  if (!upd) return { error: 'Buyurtma boshqa xodim tomonidan o\'zgartirildi' };
  const next = upd as ShopOrder;

  await refreshStaffMessages(next).catch(() => null);
  await notifyCustomer(next).catch(() => null);
  return { ok: true, order: next };
}

async function refreshHome(chatId: number) {
  try {
    const { refreshCustomerHome } = await import('@/lib/telegram/customers');
    await refreshCustomerHome(chatId);
  } catch (e) {
    console.error('[shop-orders] home refresh', e);
  }
}

/** QR ostidagi matn: mijozning faol (tugallanmagan) bot buyurtmalari. Yo'q bo'lsa — ''. */
export async function activeOrdersText(chatId: number): Promise<string> {
  const { data } = await createAdminClient()
    .from('shop_orders')
    .select('tenant_id, number, items, total, pay_method, method, status')
    .eq('chat_id', chatId)
    .in('status', ['new', 'accepted', 'ready', 'shipped'])
    .order('created_at', { ascending: false })
    .limit(3);
  const rows = (data ?? []) as Pick<ShopOrder, 'tenant_id' | 'number' | 'items' | 'total' | 'pay_method' | 'method' | 'status'>[];
  if (!rows.length) return '';
  const blocks = await Promise.all(
    rows.map(async (o) => {
      const items = o.items.slice(0, 4).map((i) => `• ${esc(i.name)} × ${i.qty}`).join('\n') + (o.items.length > 4 ? `\n• … yana ${o.items.length - 4} ta` : '');
      return `🛒 <b>Buyurtma #${o.number}</b> · ${esc(await storeTitle(o.tenant_id))}\n${items}\n💰 <b>${fmt(Number(o.total))} so'm</b> · ${PAY_LABEL[o.pay_method === 'cash' ? 'cash' : 'card']}\n${SHOP_STATUS_LABEL[o.status]}`;
    })
  );
  return blocks.join('\n\n');
}

/** Bekor qilingan buyurtmadan 60 daqiqa keyin bot bosh sahifasi yangilanadi (rejalashtiruvchi chaqiradi). */
export async function runDueHomeRefreshes() {
  const db = createAdminClient();
  const { data } = await db
    .from('shop_orders')
    .select('id, chat_id')
    .lte('home_refresh_at', new Date().toISOString())
    .not('home_refresh_at', 'is', null)
    .limit(50);
  const rows = (data ?? []) as { id: string; chat_id: number }[];
  if (!rows.length) return;
  await db.from('shop_orders').update({ home_refresh_at: null } as any).in('id', rows.map((r) => r.id));
  for (const chat of new Set(rows.map((r) => Number(r.chat_id)))) await refreshHome(chat);
}

async function notifyCustomer(o: ShopOrder) {
  const store = await storeTitle(o.tenant_id);
  const head = `🛒 <b>Buyurtma #${o.number}</b> · ${esc(store)}`;
  const text: Record<ShopOrderStatus, string> = {
    new: '',
    accepted:
      (o.pay_method === 'card' ? "✅ To'lovingiz tasdiqlandi. " : '✅ Buyurtmangiz tasdiqlandi. ') +
      (o.method === 'post'
        ? "🧺 Mahsulotlar yig'ilmoqda — pochtaga topshirganda trek raqami bilan xabar beramiz."
        : o.method === 'delivery'
          ? "🧺 Mahsulotlar yig'ilmoqda — yo'lga chiqqanda xabar beramiz."
          : "🧺 Mahsulotlar yig'ilmoqda — tayyor bo'lganda xabar beramiz."),
    ready:
      "📦 Buyurtmangiz tayyor! Do'kondan olib ketishingiz mumkin." +
      (o.pay_method === 'cash' ? `\n💵 To'lov: <b>${fmt(o.total)} so'm</b> naqd` : ''),
    shipped:
      o.method === 'post'
        ? `📮 Buyurtmangiz pochtaga topshirildi${o.taxi_service ? ` (<b>${esc(o.taxi_service)}</b>)` : ''}.` +
          `\n📍 ${esc(o.region ?? '')}, ${esc(o.district ?? '')}` +
          (o.post_track ? `\n🔢 Trek raqami: <code>${esc(o.post_track)}</code>` : '') +
          (o.pay_method === 'cash' ? `\n💵 Pochtada olganda to'lov: <b>${fmt(o.total)} so'm</b>` : '') +
          "\n\nPochtadan olganingizda «Buyurtmani ko'rish» → «Qabul qildim» ni bosing."
        :
      `🚚 Buyurtmangiz yo'lga chiqdi${o.taxi_service ? ` (${esc(o.taxi_service)})` : ''}.` +
      (o.taxi_fee ? `\n🚕 Taksi narxi: <b>${fmt(Number(o.taxi_fee))} so'm</b> — haydovchiga o'zingiz to'laysiz` : '') +
      (o.pay_method === 'cash' ? `\n💵 Buyurtma uchun kuryerga: <b>${fmt(o.total)} so'm</b> naqd` : '') +
      (o.taxi_url ? '\n\n🚕 Taksini kuzatish uchun pastdagi tugmani bosing.' : ''),
    done: '🎉 Buyurtma topshirildi. Xaridingiz uchun rahmat!',
    cancelled: `❌ Buyurtma bekor qilindi.${o.cancel_reason ? `\nSabab: ${esc(o.cancel_reason)}` : ''}${o.pay_method === 'card' ? "\n\nTo'lov qaytarilishi bo'yicha do'kon siz bilan bog'lanadi." : ''}`,
  };
  if (!text[o.status]) return;
  await sendTelegramMessage(o.chat_id, `${head}\n\n${text[o.status]}`, {
    replyMarkup: {
      inline_keyboard: [
        ...(o.status === 'shipped' && o.taxi_url ? [[{ text: '🚕 Taksini kuzatish', url: o.taxi_url }]] : []),
        [{ text: "📦 Buyurtmani ko'rish", web_app: { url: `${appUrl()}/c/orders?id=${o.id}` } }],
      ],
    } as any,
  });
  if (o.status === 'cancelled') {
    // Bekor qilish xabari alohida qoladi; 60 daqiqadan keyin bosh sahifa (QR) yangilanadi
    await createAdminClient().from('shop_orders').update({ home_refresh_at: new Date(Date.now() + 60 * 60_000).toISOString() } as any).eq('id', o.id);
  } else {
    // Qabul qilindi / yo'lda / topshirildi — QR ostidagi holat darhol yangilanadi
    await refreshHome(o.chat_id);
  }
}

export { CANCEL_REASONS } from '@/lib/shop-orders/reasons';

/** Bot: xodim inline tugmani bosdi (so:a|x|r|s|d:<id>; bekor qilish sababi — so:c<n>:<id>, orqaga — so:b:<id>). */
export async function handleShopOrderCallback(q: { id: string; data: string; chatId: number; messageId?: number }): Promise<boolean> {
  // «Bekor qilish» → avval sababni tanlash tugmalari
  const ask = /^so:(x|b):([0-9a-f-]{36})$/.exec(q.data);
  if (ask && q.messageId) {
    const id = ask[2];
    const kb =
      ask[1] === 'x'
        ? {
            inline_keyboard: [
              ...CANCEL_REASONS.map((t, i) => [{ text: `❌ ${t}`, callback_data: `so:c${i}:${id}` }]),
              [{ text: '❌ Sababsiz bekor qilish', callback_data: `so:c9:${id}` }],
              [{ text: '⬅️ Orqaga', callback_data: `so:b:${id}` }],
            ],
          }
        : { inline_keyboard: [[{ text: '✅ Qabul qilish', callback_data: `so:a:${id}` }, { text: '❌ Bekor qilish', callback_data: `so:x:${id}` }]] };
    await callTelegramApi('editMessageReplyMarkup', { chat_id: q.chatId, message_id: q.messageId, reply_markup: kb });
    await answerCallbackQuery(q.id, ask[1] === 'x' ? { text: 'Sababni tanlang — mijozga yuboriladi' } : {});
    return true;
  }
  const cm = /^so:c(\d):([0-9a-f-]{36})$/.exec(q.data);
  const m: readonly string[] | null = cm ? ['', 'x', cm[2]] : /^so:([ards]):([0-9a-f-]{36})$/.exec(q.data);
  if (!m) return false;
  const reason = cm ? (CANCEL_REASONS[Number(cm[1])] ?? '') : undefined;
  const action: ShopAction = ({ a: 'accept', x: 'cancel', r: 'ready', s: 'shipped', d: 'done' } as const)[m[1] as 'a'];
  const { data } = await createAdminClient().from('shop_orders').select('tenant_id').eq('id', m[2]).maybeSingle();
  const tenantId = (data as any)?.tenant_id as string | undefined;
  const staff = tenantId ? await staffName(tenantId, q.chatId) : null;
  const actor = staff?.name ?? null;
  if (!tenantId || !actor) {
    await answerCallbackQuery(q.id, { text: "Ruxsat yo'q", showAlert: true });
    return true;
  }
  const r = await changeShopOrder(tenantId, m[2], action, actor, { actorId: staff?.id, reason });
  await answerCallbackQuery(q.id, 'error' in r ? { text: r.error, showAlert: true } : { text: SHOP_STATUS_LABEL[r.order.status] });
  return true;
}

// ---------------------------------------------------------------------
// Ro'yxatlar
// ---------------------------------------------------------------------

async function storeCard(tenantId: string) {
  const db = createAdminClient(tenantId);
  const [{ data: c }, { data: t }] = await Promise.all([
    db.from('company_settings').select('company_name, company_logo_url, company_phone, company_address, geo_lat, geo_lng').eq('tenant_id', tenantId).maybeSingle(),
    db.from('tenants').select('name, slug').eq('id', tenantId).maybeSingle(),
  ]);
  const cs = (c ?? {}) as any;
  return {
    name: String(cs.company_name || (t as any)?.name || "Do'kon"),
    logo: (cs.company_logo_url as string | null) ?? null,
    phone: (cs.company_phone as string | null) ?? null,
    address: (cs.company_address as string | null) ?? null,
    lat: cs.geo_lat != null ? Number(cs.geo_lat) : null,
    lng: cs.geo_lng != null ? Number(cs.geo_lng) : null,
  };
}

export type MyShopOrder = Awaited<ReturnType<typeof myShopOrders>>[number];

/** Mijoz: o'z bot buyurtmalari — to'liq ma'lumot bilan (Mini App «Buyurtmalarim» sahifasi). */
export async function myShopOrders(chatId: number) {
  const { data } = await createAdminClient()
    .from('shop_orders')
    .select('id, tenant_id, number, items, subtotal, delivery_fee, taxi_fee, total, method, pay_method, address, region, district, post_track, post_door, lat, lng, phone, extra_phone, comment, taxi_url, taxi_service, distance_km, status, status_log, created_at, updated_at, cancel_reason')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .limit(30);
  const rows = (data ?? []) as any[];
  const tids = [...new Set(rows.map((r) => r.tenant_id as string))];
  const stores = new Map<string, Awaited<ReturnType<typeof storeCard>>>();
  await Promise.all(tids.map(async (t) => stores.set(t, await storeCard(t))));
  return rows.map((r) => {
    const st = stores.get(r.tenant_id)!;
    const items = ((r.items ?? []) as ShopOrderItem[]).map((i) => ({ ...i, image: i.image ? (/^https?:/.test(i.image) ? i.image : getR2PublicUrl(i.image)) : null }));
    return {
      id: r.id as string,
      number: r.number as number,
      store: st?.name ?? "Do'kon",
      storeInfo: st,
      items,
      count: items.reduce((s, i) => s + i.qty, 0),
      subtotal: Number(r.subtotal),
      deliveryFee: Number(r.delivery_fee) || 0,
      taxiFee: Number(r.taxi_fee) || 0,
      total: Number(r.total),
      method: r.method as 'pickup' | 'delivery' | 'post',
      region: (r.region as string | null) ?? null,
      district: (r.district as string | null) ?? null,
      track: (r.post_track as string | null) ?? null,
      postDoor: r.post_door === true,
      pay: (r.pay_method === 'cash' ? 'cash' : 'card') as 'cash' | 'card',
      address: (r.address as string | null) ?? null,
      lat: r.lat != null ? Number(r.lat) : null,
      lng: r.lng != null ? Number(r.lng) : null,
      phone: (r.phone as string | null) ?? null,
      extraPhone: (r.extra_phone as string | null) ?? null,
      comment: (r.comment as string | null) ?? null,
      taxiUrl: (r.taxi_url as string | null) ?? null,
      taxiService: (r.taxi_service as string | null) ?? null,
      distanceKm: r.distance_km != null ? Number(r.distance_km) : null,
      status: r.status as ShopOrderStatus,
      label: SHOP_STATUS_LABEL[r.status as ShopOrderStatus],
      log: { new: r.created_at as string, ...((r.status_log ?? {}) as Partial<Record<ShopOrderStatus, string>>) },
      reason: r.status === 'cancelled' ? ((r.cancel_reason as string | null) ?? null) : null,
      created_at: r.created_at as string,
      updated_at: r.updated_at as string,
    };
  });
}

/** Mijoz «Qabul qildim» — tayyor yoki yo'ldagi buyurtma topshirildi deb belgilanadi. */
export async function customerReceivedOrder(chatId: number, id: string, who: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: 'Buyurtma topilmadi' };
  const { data } = await createAdminClient().from('shop_orders').select('id, tenant_id, status, chat_id').eq('id', id).eq('chat_id', chatId).maybeSingle();
  const o = data as { id: string; tenant_id: string; status: ShopOrderStatus } | null;
  if (!o) return { error: 'Buyurtma topilmadi' };
  if (o.status !== 'shipped' && o.status !== 'ready') return { error: `Buyurtma holati: ${SHOP_STATUS_LABEL[o.status]}` };
  const r = await changeShopOrder(o.tenant_id, o.id, 'done', `Mijoz${who ? ` (${who})` : ''}`);
  return 'error' in r ? { error: r.error } : { ok: true as const };
}

export async function tenantShopOrders(tenantId: string) {
  const { data } = await createAdminClient(tenantId)
    .from('shop_orders')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(200);
  // Cheklar ochiq havolasiz — Merko orqali (xodim sessiyasi bilan) ko'rsatiladi
  return ((data ?? []) as ShopOrder[]).map((o) => {
    const n = o.receipt_paths?.length || (o.receipt_path ? 1 : 0);
    const urls = Array.from({ length: n }, (_, i) => `/api/shop-orders/receipt?o=${o.id}&i=${i}`);
    return { ...o, receipt_url: urls[0] ?? null, receipt_urls: urls };
  });
}

/** Merko sayti: tasdiq kutayotgan bot buyurtmalari (jonli bildirishnoma uchun). */
export async function pendingShopOrders(tenantId: string) {
  const { data } = await createAdminClient(tenantId)
    .from('shop_orders')
    .select('id, number, customer_name, total, created_at')
    .eq('tenant_id', tenantId)
    .eq('status', 'new')
    .order('created_at', { ascending: false })
    .limit(20);
  const rows = (data ?? []) as { id: string; number: number; customer_name: string | null; total: number; created_at: string }[];
  return { count: rows.length, latest: rows.map((r) => ({ ...r, total: Number(r.total) })) };
}
