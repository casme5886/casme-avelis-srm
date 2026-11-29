import { createHash, randomBytes } from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTenantById, tenantAccess, type Tenant } from '@/lib/tenant/server';
import { moduleInPlan, TRIAL_PLAN } from '@/lib/tenant/plans';

/**
 * Ochiq API (v1) uchun kalit tekshiruvi.
 *
 * Kalit: `Authorization: Bearer mk_live_...` (yoki `X-Api-Key`).
 * Bazada faqat SHA-256 xeshi saqlanadi — kalitning o'zi faqat yaratilganda
 * bir marta ko'rsatiladi. Har bir so'rov FAQAT kalit egasi bo'lgan biznes
 * ma'lumotini ko'radi: barcha so'rovlarda tenant_id aniq filtrlanadi.
 */

export type ApiScope = 'read' | 'write';
export type ApiContext = { tenant: Tenant; keyId: string; scopes: ApiScope[] };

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

/** API moduli yoqilganmi: tenant sozlamasi bo'lsa o'sha, bo'lmasa tarif bo'yicha. */
function apiModuleOn(t: Tenant) {
  const v = t.modules?.api;
  if (typeof v === 'boolean') return v;
  return t.plan_name === TRIAL_PLAN || moduleInPlan('api', t.plan_name);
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

export async function authenticateApi(
  req: NextRequest,
  need: ApiScope = 'read'
): Promise<{ ctx: ApiContext } | { res: NextResponse }> {
  const auth = req.headers.get('authorization') || '';
  const raw = (auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : req.headers.get('x-api-key') || '').trim();
  if (!raw.startsWith(API_KEY_PREFIX)) {
    return { res: apiError(401, 'unauthorized', 'API kaliti yuborilmagan yoki noto\'g\'ri. Header: Authorization: Bearer mk_live_...') };
  }

  const db = createAdminClient();
  const { data: key } = await db
    .from('api_keys')
    .select('id, tenant_id, scopes, revoked_at, last_used_at')
    .eq('key_hash', hashKey(raw))
    .maybeSingle();
  if (!key || (key as any).revoked_at) return { res: apiError(401, 'unauthorized', 'API kaliti topilmadi yoki o\'chirilgan') };

  const k = key as { id: string; tenant_id: string; scopes: ApiScope[]; last_used_at: string | null };
  if (rateLimited(k.id)) {
    return { res: apiError(429, 'rate_limited', `Daqiqasiga ${RATE_LIMIT} ta so'rovdan oshmasin`, { 'Retry-After': '60' }) };
  }

  const tenant = await getTenantById(k.tenant_id);
  if (!tenant) return { res: apiError(401, 'unauthorized', 'Biznes topilmadi') };
  const access = tenantAccess(tenant);
  if (access !== 'ok') return { res: apiError(403, 'subscription_inactive', 'Obuna faol emas') };
  if (!apiModuleOn(tenant)) return { res: apiError(403, 'module_disabled', 'API moduli tarifingizda yoqilmagan') };
  if (!k.scopes.includes(need)) return { res: apiError(403, 'forbidden', `Bu kalitda "${need}" ruxsati yo'q`) };

  // last_used_at — daqiqasiga bir martadan ko'p yozmaymiz.
  if (!k.last_used_at || Date.now() - new Date(k.last_used_at).getTime() > 60_000) {
    void db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', k.id).then(() => undefined);
  }

  return { ctx: { tenant, keyId: k.id, scopes: k.scopes } };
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

export function tdb(ctx: ApiContext) {
  return createAdminClient(ctx.tenant.id);
}
