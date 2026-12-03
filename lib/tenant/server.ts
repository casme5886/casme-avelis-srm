import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Mijozlar (tenant) — server tomonidagi yordamchilar.
 * Har bir mijoz o'z subdomeni orqali ochiladi: `<slug>.merko.uz`
 * (yoki `domains` ro'yxatidagi o'z domeni, masalan kassa.dokon.uz).
 */

export type Tenant = {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'blocked';
  plan_name: string;
  max_stores: number;
  expires_at: string | null;
  modules: Record<string, boolean>;
  domains: string[];
  contact_name: string | null;
  contact_phone: string | null;
  note: string | null;
  is_trial?: boolean;
  is_demo?: boolean;
  grace_days?: number | null;
  created_at: string;
};

/**
 * Tizim hisobi: bosh admin(lar) profili shu yashirin biznesga bog'langan
 * (bazada har bir profil biror biznesga tegishli bo'lishi shart). U mijozlar
 * ro'yxati, hisobotlar, cron va kirish sahifasida ko'rinmaydi.
 */
export const SYSTEM_TENANT_SLUG = 'system';

/** Asosiy domen (subdomenlar shu ostida): merko.uz */
export const BASE_DOMAIN = (process.env.APP_BASE_DOMAIN || 'merko.uz').toLowerCase();
/** Bosh admin paneli subdomeni */
export const ADMIN_SUBDOMAIN = 'admin';

const cache = new Map<string, { at: number; t: Tenant | null }>();
const TTL = 30_000;

export function hostToSlug(host: string): string | null {
  const h = host.toLowerCase().split(':')[0];
  if (h.endsWith('.' + BASE_DOMAIN)) {
    const sub = h.slice(0, -(BASE_DOMAIN.length + 1));
    return sub && !sub.includes('.') ? sub : null;
  }
  return null;
}

/** Domen bo'yicha mijozni topish (subdomen yoki o'z domeni). */
export async function getTenantByHost(host: string): Promise<Tenant | null> {
  const h = host.toLowerCase().split(':')[0];
  const hit = cache.get(h);
  if (hit && Date.now() - hit.at < TTL) return hit.t;

  const admin = createAdminClient();
  const slug = hostToSlug(h);
  let t: Tenant | null = null;
  if (slug) {
    const { data } = await admin.from('tenants').select('*').eq('slug', slug).maybeSingle();
    t = (data as Tenant) ?? null;
  }
  if (!t) {
    const { data } = await admin.from('tenants').select('*').contains('domains', [h]).maybeSingle();
    t = (data as Tenant) ?? null;
  }
  cache.set(h, { at: Date.now(), t });
  return t;
}

export async function getTenantById(id: string): Promise<Tenant | null> {
  const { data } = await createAdminClient().from('tenants').select('*').eq('id', id).maybeSingle();
  return (data as Tenant) ?? null;
}

/** Cron va bot uchun: faol mijozlar. */
export async function listActiveTenants(): Promise<Tenant[]> {
  const { data } = await createAdminClient().from('tenants').select('*').eq('status', 'active').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false);
  return (data ?? []) as Tenant[];
}

/** Obuna holati: faol / muddati o'tgan / bloklangan. */
export function tenantAccess(t: Pick<Tenant, 'status' | 'expires_at'> & { grace_days?: number | null }): 'ok' | 'limited' | 'blocked' | 'expired' {
  if (t.status === 'blocked') return 'blocked';
  if (t.expires_at) {
    const end = new Date(t.expires_at + 'T23:59:59+05:00').getTime();
    if (end < Date.now()) {
      // Imtiyozli davr: muddat o'tgach N kun qisman bloklanadi (ko'rish mumkin, sotuv yo'q).
      const grace = Math.max(0, Number(t.grace_days ?? 7));
      return end + grace * 86400000 >= Date.now() ? 'limited' : 'expired';
    }
  }
  return 'ok';
}

export function clearTenantCache() {
  cache.clear();
}
