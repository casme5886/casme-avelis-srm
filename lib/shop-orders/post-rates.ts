import 'server-only';
import { FARGO_API_NAME, districtOf, regionOf } from '@/lib/uz-regions';

/**
 * Viloyatga pochta narxi — pochtalarning o'z saytidagi ochiq kalkulyatorlari orqali:
 *  • Fargo        — fargo.uz/api/calculate-tariff  (punktdan punktga)
 *  • EMU Express  — api.emu.uz/api/v1/calculator   (PVZgacha, QQS bilan)
 *  • O'zbekiston pochtasi — new.pochta.uz/api/v1/calculator (mayda paket / posilka)
 *  • BTS Express  — rasmiy API (docs.bts.uz): do'konning BTS login/paroli bilan
 * Natija 6 soat keshlanadi; pochta javob bermasa — «narxi pochtada» ko'rinadi.
 */

export type PostPoint = { region: string; district: string };
export type BtsCreds = { login: string; password: string; server: string };
type Ctx = { bts?: BtsCreds | null };
export type PostQuote = { service: string; price: number | null; days: string | null; auto: boolean; door: boolean; note?: string };
type Rate = { price: number; days: string | null; door: boolean };

const UA = { 'user-agent': 'Mozilla/5.0 (compatible; MerkoBot/1.0; +https://merko.uz)', accept: 'application/json' };
const TIMEOUT = 7000;

const cache = new Map<string, { at: number; v: unknown }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v as T;
  const v = await fn();
  if (v != null) cache.set(key, { at: Date.now(), v });
  if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
  return v;
}

async function getJson(url: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(TIMEOUT), cache: 'no-store' });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}

const ALIAS: Record<string, string> = { piskent: 'pskent' };

/** Nomlarni solishtirish: apostroflar, «tumani/shahri», q/k, x/h, o/a farqlari olib tashlanadi. */
function key(name: string) {
  const n = name.toLowerCase().replace(/[ʻʼ'`‘’"“”]/g, '');
  const kind = /\b(shahri|shahar|sh\.?|shaxri|city)\b/.test(n) ? 's' : 't';
  const base = n
    .replace(/\b(tumani|tuman|shahri|shahar|shaxri|sh\.?|district|city|region|viloyati|respublikasi)\b/g, '')
    .replace(/[^a-z]/g, '')
    .replace(/q/g, 'k')
    .replace(/h/g, 'x')
    .replace(/[ou]/g, 'a')
    .replace(/(.)\1+/g, '$1');
  return { kind, base: ALIAS[base] ?? base };
}

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111;

// ---------------------------------------------------------------------------
// Fargo
// ---------------------------------------------------------------------------
function fargoPoint(p: PostPoint, type = 2) {
  const r = regionOf(p.region);
  const d = districtOf(p.region, p.district);
  if (!r || !d) return null;
  return { city_id: r.fargoCityId, city: r.fargoCity, region_id: d[0], district: FARGO_API_NAME[d[0]] ?? d[1], latitude: d[2], longitude: d[3], type };
}

async function fargo(from: PostPoint, to: PostPoint, kg: number, door: boolean): Promise<Rate | null> {
  if (door) {
    const r = await fargoOne(from, to, kg, 1).catch(() => null);
    if (r) return { ...r, door: true };
  }
  const r = await fargoOne(from, to, kg, 2);
  return r ? { ...r, door: false } : null;
}

/** Fargo: punktdan (2) → punktga (2) yoki eshikka (1). */
async function fargoOne(from: PostPoint, to: PostPoint, kg: number, toType: number): Promise<{ price: number; days: string | null } | null> {
  const f = fargoPoint(from, 2);
  const t = fargoPoint(to, toType);
  if (!f || !t) return null;
  const j = await getJson('https://fargo.uz/api/calculate-tariff', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://fargo.uz', referer: 'https://fargo.uz/uz/rates' },
    body: JSON.stringify({ from: f, to: t, parcel_size: { weight: Math.max(0.1, kg), height: 10, width: 15, length: 20 } }),
  });
  const res = (j?.results ?? []) as { price?: { total?: number }; title?: string }[];
  const best = res.filter((x) => Number(x.price?.total) > 0).sort((a, b) => Number(a.price!.total) - Number(b.price!.total))[0];
  if (!best) return null;
  const days = /(\d+)\s*(kun|день|дн)/i.exec(best.title ?? '')?.[1];
  return { price: Number(best.price!.total), days: days ? `${days} kun` : null };
}

// ---------------------------------------------------------------------------
// EMU Express
// ---------------------------------------------------------------------------
type EmuCity = { id: number; uz: string; region: string };
async function emuCities(): Promise<EmuCity[]> {
  return cached('emu:cities', 24 * 3600_000, async () => {
    const j = (await getJson('https://api.emu.uz/api/v1/cities')) as any[];
    return j
      .filter((c) => c.is_active !== false && (c.type === 'domestic' || c.iso_alpha2 === 'UZ'))
      .map((c) => ({ id: Number(c.id), uz: String(c.i18n_name?.UZ ?? c.name ?? ''), region: String(c.region_name?.UZ ?? '') }));
  });
}

function matchByName<T extends { name: string; region?: string }>(list: T[], p: PostPoint): T | null {
  const want = key(p.district);
  const reg = key(p.region).base;
  const same = list.filter((c) => key(c.name).base === want.base);
  if (!same.length) return null;
  const inRegion = same.filter((c) => !c.region || key(c.region).base.startsWith(reg.slice(0, 5)) || reg.startsWith(key(c.region).base.slice(0, 5)));
  const pool = inRegion.length ? inRegion : same;
  return pool.find((c) => key(c.name).kind === want.kind) ?? pool[0];
}

async function emu(from: PostPoint, to: PostPoint, kg: number, door: boolean): Promise<Rate | null> {
  const cities = (await emuCities()).map((c) => ({ ...c, name: c.uz }));
  const f = matchByName(cities, from);
  const t = matchByName(cities, to);
  if (!f || !t) return null;
  const j = await getJson('https://api.emu.uz/api/v1/calculator?platform=app', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://emu.uz', referer: 'https://emu.uz/' },
    body: JSON.stringify({ sender_city_id: f.id, receiver_city_id: t.id, service: null, packages: [{ mass: Math.max(0.1, kg), length: 20, width: 15, height: 10 }] }),
  });
  // service 1 — «PVZgacha» (DO OFISA), 3 — «Uygacha» (NA DOM)
  const list = ((j?.results ?? []) as any[]).filter((x) => Number(x.price_with_vat ?? x.price) > 0);
  const home = door ? list.find((x) => Number(x.service_id) === 3) : undefined;
  const r = home ?? list.find((x) => Number(x.service_id) === 1) ?? list[0];
  const price = Number(r?.price_with_vat ?? r?.price);
  if (!(price > 0)) return null;
  const d1 = Number(r.min_delivery_days);
  const d2 = Number(r.max_delivery_days);
  return { price, days: d1 && d2 ? (d1 === d2 ? `${d1} kun` : `${d1}–${d2} kun`) : null, door: !!home };
}

// ---------------------------------------------------------------------------
// O'zbekiston pochtasi (UzPost)
// ---------------------------------------------------------------------------
const UZPOST = 'https://new.pochta.uz/api/v1/calculator/';
function uzpostRegionName(region: string) {
  if (region === 'Toshkent shahri') return 'Toshkent shahar';
  if (region === 'Toshkent viloyati') return 'Toshkent viloyati';
  if (region.startsWith('Qoraqalpog')) return "Qoraqalpog'iston Respublikasi";
  return region.replace(/ viloyati$/, '');
}

async function uzpostJurisdiction(p: PostPoint): Promise<number | null> {
  const d = districtOf(p.region, p.district);
  if (!d) return null;
  const regions = (await cached('uzpost:regions', 24 * 3600_000, () => getJson(`${UZPOST}regions/uzb/`))) as Record<string, string>;
  const plain = (x: string) => x.toLowerCase().replace(/[ʻʼ'`‘’]/g, '').trim();
  const wantName = plain(uzpostRegionName(p.region));
  const rid =
    Object.entries(regions ?? {}).find(([n]) => plain(n) === wantName)?.[1] ??
    Object.entries(regions ?? {}).find(([n]) => key(n).base === key(wantName).base && !/toshkent/i.test(n))?.[1];
  if (!rid) return null;
  const list = (
    (await cached(`uzpost:d:${rid}`, 24 * 3600_000, () => getJson(`${UZPOST}locations-district/uzb/?ParentId=${rid}`))) as { data?: any[] }
  )?.data ?? [];
  const items = list.map((x) => ({ id: Number(x.id), name: String(x.name ?? ''), lat: Number(x.lat), lng: Number(x.lng) }));
  const byName = matchByName(items, p);
  if (byName) return byName.id;
  // Nom mos kelmasa — eng yaqin tuman markazi (25 km gacha)
  const near = items
    .filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng))
    .map((x) => ({ x, km: dist([x.lat, x.lng], [d[2], d[3]]) }))
    .sort((a, b) => a.km - b.km)[0];
  return near && near.km < 25 ? near.x.id : null;
}

/** O'zbekiston pochtasi — faqat bo'limgacha (uyga yetkazish kalkulyatorda yo'q). */
async function uzpost(from: PostPoint, to: PostPoint, kg: number): Promise<Rate | null> {
  const [f, t] = await Promise.all([uzpostJurisdiction(from), uzpostJurisdiction(to)]);
  if (!f || !t) return null;
  // 2 kg gacha — «Mayda paket», undan og'ir — «Posilka» (30 kg gacha)
  const service = kg <= 2 ? 135 : 136;
  const j = await getJson(`${UZPOST}order-price/?ServiceTypeId=${service}&FromJurisdictionId=${f}&Weight=${Math.max(0.05, kg)}&ToJurisdictionId=${t}`);
  const total = Number((Array.isArray(j) ? j : [j])[0]?.data?.list?.[0]?.price?.total);
  if (!(total > 0)) return null;
  return { price: total, days: null, door: false };
}

// ---------------------------------------------------------------------------
// BTS Express — rasmiy API (login/parol BTS bilan shartnoma asosida beriladi)
// ---------------------------------------------------------------------------
const BTS_REGION: Record<string, string> = {
  'Toshkent shahri': '01',
  'Toshkent viloyati': '10',
  'Sirdaryo viloyati': '20',
  'Jizzax viloyati': '25',
  'Samarqand viloyati': '30',
  "Farg'ona viloyati": '40',
  'Namangan viloyati': '50',
  'Andijon viloyati': '60',
  'Qashqadaryo viloyati': '70',
  'Surxondaryo viloyati': '75',
  'Buxoro viloyati': '80',
  'Navoiy viloyati': '85',
  'Xorazm viloyati': '90',
  "Qoraqalpog'iston Respublikasi": '95',
};
const btsTokens = new Map<string, { token: string; at: number }>();

async function btsToken(c: BtsCreds, fresh = false): Promise<string> {
  const k = `${c.server}|${c.login}`;
  const hit = btsTokens.get(k);
  if (!fresh && hit && Date.now() - hit.at < 20 * 3600_000) return hit.token; // token 24 soat amal qiladi
  const j = await getJson(`${c.server}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', language: 'uz' },
    body: JSON.stringify({ login: c.login, password: c.password }),
  });
  const token = String(j?.data?.access_token ?? '');
  if (!token) throw new Error('BTS login rad etildi');
  btsTokens.set(k, { token, at: Date.now() });
  return token;
}

async function btsGet(c: BtsCreds, path: string, init: RequestInit = {}): Promise<any> {
  const call = async (fresh: boolean) =>
    fetch(`${c.server}${path}`, {
      ...init,
      headers: { ...UA, 'content-type': 'application/json', language: 'uz', authorization: `Bearer ${await btsToken(c, fresh)}`, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT),
      cache: 'no-store',
    });
  let r = await call(false);
  if (r.status === 401) r = await call(true);
  if (!r.ok && r.status !== 422) throw new Error(`BTS ${r.status}`);
  return r.json();
}

async function btsCityCode(c: BtsCreds, p: PostPoint): Promise<string | null> {
  const rc = BTS_REGION[p.region];
  if (!rc) return null;
  const items = await cached(`bts:cities:${c.server}:${rc}`, 24 * 3600_000, async () => {
    const out: { code: string; name: string; office: boolean }[] = [];
    for (let page = 1; page <= 5; page++) {
      const j = await btsGet(c, `/v1/directory/cities?regionCode=${rc}&page=${page}&per-page=100`);
      const list = (j?.data?.items ?? []) as any[];
      out.push(...list.map((x) => ({ code: String(x.code), name: String(x.name ?? ''), office: x.office_exists !== false })));
      if (!j?.data?._meta || page >= Number(j.data._meta.pageCount ?? 1)) break;
    }
    return out;
  });
  return matchByName(items, p)?.code ?? null;
}

async function bts(from: PostPoint, to: PostPoint, kg: number, door: boolean, ctx: Ctx): Promise<Rate | null> {
  const c = ctx.bts;
  if (!c) return null;
  const [f, t] = await Promise.all([btsCityCode(c, from), btsCityCode(c, to)]);
  if (!f || !t) return null;
  const j = await btsGet(c, '/v1/order-calculate/index', {
    method: 'POST',
    body: JSON.stringify({
      senderCityCode: f,
      receiverCityCode: t,
      pickup_type: 'branch',
      dropoff_type: door ? 'courier' : 'branch',
      is_multiple_cost: 1,
      weight: Math.max(0.1, kg),
      volume: { x: 20, y: 15, z: 10 },
    }),
  });
  const d = j?.data ?? {};
  const home = door && d.branch_to_courier?.available && Number(d.branch_to_courier.price) > 0 ? Number(d.branch_to_courier.price) : 0;
  const office = d.branch_to_branch?.available && Number(d.branch_to_branch.price) > 0 ? Number(d.branch_to_branch.price) : 0;
  if (home) return { price: home, days: null, door: true };
  if (office) return { price: office, days: null, door: false };
  return null;
}

const CALC: Record<string, (f: PostPoint, t: PostPoint, kg: number, door: boolean, ctx: Ctx) => Promise<Rate | null>> = {
  Fargo: fargo,
  'EMU Express': emu,
  "O'zbekiston pochtasi": uzpost,
  'BTS Express': bts,
};

/**
 * Do'kon tanlagan pochtalar bo'yicha narxlar.
 * Avtomatik hisoblanadigan pochta shu manzilga xizmat ko'rsatmasa — ro'yxatga kirmaydi.
 * Javob olinmasa (sayt ishlamasa) — narxsiz, «pochtada aniqlanadi» bo'lib qoladi.
 */
export async function postQuotes(
  services: string[],
  from: PostPoint,
  to: PostPoint,
  grams: number,
  manualFee: number,
  door = false,
  ctx: Ctx = {}
): Promise<PostQuote[]> {
  const kg = Math.round(Math.max(50, grams)) / 1000;
  const kgKey = Math.ceil(kg * 10) / 10;
  const out = await Promise.all(
    services.map(async (s): Promise<PostQuote | null> => {
      const fn = s === 'BTS Express' && !ctx.bts ? undefined : CALC[s];
      if (!fn) return { service: s, price: manualFee > 0 ? manualFee : null, days: null, auto: false, door: false };
      try {
        const r = await cached(`q:${s}:${s === 'BTS Express' ? ctx.bts?.login ?? '' : ''}:${from.region}:${from.district}:${to.region}:${to.district}:${kgKey}:${door ? 1 : 0}`, 6 * 3600_000, () =>
          fn(from, to, kgKey, door, ctx)
        );
        if (!r) return null; // bu manzilga xizmat yo'q
        return { service: s, price: Math.ceil(r.price / 100) * 100, days: r.days, auto: true, door: r.door };
      } catch (e) {
        console.error('[post-rates]', s, (e as Error).message);
        return { service: s, price: null, days: null, auto: true, door: false, note: 'Narx olinmadi' };
      }
    })
  );
  return out.filter((x): x is PostQuote => !!x);
}
