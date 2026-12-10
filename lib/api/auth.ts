import { createHash, randomBytes } from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTenantById, tenantAccess, type Tenant } from '@/lib/tenant/server';
import { moduleOn } from '@/lib/tenant/plans';

/**
 * Ochiq API (v1) uchun kalit tekshiruvi.
 *
 * Kalit: `Authorization: Bearer mk_live_...` (yoki `X-Api-Key`).
 * Bazada faqat SHA-256 xeshi saqlanadi — kalitning o'zi faqat yaratilganda
 * bir marta ko'rsatiladi. Har bir so'rov FAQAT kalit egasi bo'lgan biznes
 * ma'lumotini ko'radi: barcha so'rovlarda tenant_id aniq filtrlanadi.
 *
 * Kalit cheklovlari: bo'limlar (resources), omborlar, muddat, IP manzillar.
 */

export type ApiScope = 'read' | 'write';
export const API_RESOURCES = ['products', 'stock', 'orders', 'customers'] as const;
export type ApiResource = (typeof API_RESOURCES)[number];

export type ApiContext = {
  tenant: Tenant;
  keyId: string;
  scopes: ApiScope[];
  /** null — barcha omborlar */
  warehouseIds: string[] | null;
};

export const API_KEY_PREFIX = 'mk_live_';

export function hashKey(key: string) {
  return createHash('sha256').update(key).digest('hex');
}

export function generateKey() {
  const key = API_KEY_PREFIX + randomBytes(24).toString('base64url');
  return { key, prefix: key.slice(0, API_KEY_PREFIX.length + 6), hash: hashKey(key) };
}

export function apiError(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}

/** API moduli yoqilganmi — boshqa modullar kabi (admin paneldagi holat bilan bir xil). */
export function apiModuleOn(t: Pick<Tenant, 'modules'>) {
  return moduleOn(t.modules, 'api');
}

function isPrivateIp(ip: string) {
  return /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|f[cd])/i.test(ip);
}

/** Mijoz serverining haqiqiy IP manzili (Cloudflare / proksi orqasida ham). */
export function clientIp(req: NextRequest) {
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const chain = (req.headers.get('x-forwarded-for') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const real = req.headers.get('x-real-ip')?.trim();
  return chain.find((ip) => !isPrivateIp(ip)) || (real && !isPrivateIp(real) ? real : '') || chain[0] || real || '';
}

// Oddiy daqiqalik cheklov (bitta server nusxasi uchun yetarli).
const RATE_LIMIT = 120;
const hits = new Map<string, { at: number; n: number }>();
function rateLimited(keyId: string) {
  const now = Date.now();
  const h = hits.get(keyId);
  if (!h || now - h.at > 60_000) {
    hits.set(keyId, { at: now, n: 1 });
    return false;
  }
  h.n += 1;
  return h.n > RATE_LIMIT;
}

type AuthFail = { res: NextResponse; tenantId?: string; keyId?: string };

export async function authenticateApi(
  req: NextRequest,
  need: ApiScope = 'read',
  resource?: ApiResource
): Promise<{ ctx: ApiContext } | AuthFail> {
  const auth = req.headers.get('authorization') || '';
  const raw = (auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : req.headers.get('x-api-key') || '').trim();
  if (!raw.startsWith(API_KEY_PREFIX)) {
    return { res: apiError(401, 'unauthorized', "API kaliti yuborilmagan yoki noto'g'ri. Header: Authorization: Bearer mk_live_...") };
  }

  const db = createAdminClient();
  const { data: key } = await db
    .from('api_keys')
    .select('id, name, tenant_id, scopes, resources, warehouse_ids, expires_at, allowed_ips, revoked_at, last_used_at')
    .eq('key_hash', hashKey(raw))
    .maybeSingle();
  if (!key || (key as any).revoked_at) return { res: apiError(401, 'unauthorized', "API kaliti topilmadi yoki o'chirilgan") };

  const k = key as {
    id: string;
    tenant_id: string;
    scopes: ApiScope[];
    resources: string[] | null;
    warehouse_ids: string[] | null;
    expires_at: string | null;
    allowed_ips: string[] | null;
    last_used_at: string | null;
  };
  const fail = (status: number, code: string, message: string, headers?: Record<string, string>): AuthFail => ({
    res: apiError(status, code, message, headers),
    tenantId: k.tenant_id,
    keyId: k.id,
  });

  if (k.expires_at && new Date(k.expires_at).getTime() < Date.now()) return fail(401, 'key_expired', 'API kalitining muddati tugagan');
  if (k.allowed_ips?.length) {
    const ip = clientIp(req);
    if (!k.allowed_ips.includes(ip)) return fail(403, 'ip_not_allowed', `Bu IP manzildan ruxsat yo'q: ${ip || "noma'lum"}`);
  }
  if (rateLimited(k.id)) return fail(429, 'rate_limited', `Daqiqasiga ${RATE_LIMIT} ta so'rovdan oshmasin`, { 'Retry-After': '60' });

  const tenant = await getTenantById(k.tenant_id);
  if (!tenant) return fail(401, 'unauthorized', 'Biznes topilmadi');
  if (tenantAccess(tenant) !== 'ok') return fail(403, 'subscription_inactive', 'Obuna faol emas');
  // MarketHub — Merko'ning o'z ilovasi: uning kaliti har qanday tarifda ishlaydi (API moduli faqat tashqi tizimlar uchun)
  if ((k as any).name !== 'MarketHub' && !apiModuleOn(tenant)) return fail(403, 'module_disabled', 'API moduli tarifingizda yoqilmagan');
  if (!k.scopes.includes(need)) return fail(403, 'forbidden', `Bu kalitda "${need}" ruxsati yo'q`);
  if (resource && k.resources?.length && !k.resources.includes(resource)) {
    return fail(403, 'forbidden', `Bu kalitga "${resource}" bo'limi ochilmagan`);
  }

  // last_used_at — daqiqasiga bir martadan ko'p yozmaymiz.
  if (!k.last_used_at || Date.now() - new Date(k.last_used_at).getTime() > 60_000) {
    void db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', k.id).then(() => undefined);
  }

  return {
    ctx: { tenant, keyId: k.id, scopes: k.scopes, warehouseIds: k.warehouse_ids?.length ? k.warehouse_ids : null },
  };
}

function logRequest(req: NextRequest, tenantId: string, keyId: string | undefined, status: number, ms: number, error?: string) {
  void createAdminClient()
    .from('api_request_logs')
    .insert({
      tenant_id: tenantId,
      key_id: keyId ?? null,
      method: req.method,
      path: req.nextUrl.pathname + (req.nextUrl.search ? req.nextUrl.search.slice(0, 300) : ''),
      status,
      ms,
      ip: clientIp(req) || null,
      error: error?.slice(0, 300) ?? null,
    })
    .then(() => undefined);
}

/**
 * Barcha v1 marshrutlari shu o'ram orqali: kalit tekshiruvi, cheklovlar,
 * xatolarni ushlash va so'rovlar jurnaliga yozish.
 */
export function withApi<P = Record<string, string>>(
  opts: { scope?: ApiScope; resource?: ApiResource },
  handler: (req: NextRequest, ctx: ApiContext, params: P) => Promise<Response>
) {
  return async (req: NextRequest, route: { params: Promise<P> }) => {
    const t0 = Date.now();
    const a = await authenticateApi(req, opts.scope ?? 'read', opts.resource);
    if ('res' in a) {
      if (a.tenantId) logRequest(req, a.tenantId, a.keyId, a.res.status, Date.now() - t0, `auth:${a.res.status}`);
      return a.res;
    }
    let res: Response;
    let err: string | undefined;
    try {
      res = await handler(req, a.ctx, (await route?.params) as P);
    } catch (e) {
      err = e instanceof Error ? e.message : String(e);
      console.error('[api]', req.nextUrl.pathname, err);
      res = apiError(500, 'internal_error', 'Ichki xato');
    }
    if (!err && res.status >= 400) {
      try {
        err = ((await res.clone().json()) as any)?.error?.message;
      } catch {
        /* javob JSON emas */
      }
    }
    logRequest(req, a.ctx.tenant.id, a.ctx.keyId, res.status, Date.now() - t0, err);
    return res;
  };
}

/** limit/offset o'qish (limit 1..200, standart 50). */
export function paging(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(200, Math.max(1, Number(sp.get('limit')) || 50));
  const offset = Math.max(0, Number(sp.get('offset')) || 0);
  return { limit, offset };
}

export function isoParam(req: NextRequest, name: string): string | null {
  const v = req.nextUrl.searchParams.get(name);
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function list(data: unknown[], limit: number, offset: number, total: number | null) {
  return NextResponse.json({ data, meta: { limit, offset, total } });
}

export function dbError(message: string) {
  return apiError(500, 'db_error', message);
}

export function tdb(ctx: ApiContext) {
  return createAdminClient(ctx.tenant.id);
}
