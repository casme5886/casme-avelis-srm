import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Mijozlar (tenant) — server tomonidagi yordamchilar.
 * Har bir mijoz o'z subdomeni orqali ochiladi: `<slug>.merko.uz`
 * (yoki `domains` ro'yxatidagi o'z domeni, masalan srm.casme.uz).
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
  created_at: string;
};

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
  const { data } = await createAdminClient().from('tenants').select('*').eq('status', 'active');
  return (data ?? []) as Tenant[];
}

/** Obuna holati: faol / muddati o'tgan / bloklangan. */
export function tenantAccess(t: Pick<Tenant, 'status' | 'expires_at'>): 'ok' | 'blocked' | 'expired' {
  if (t.status === 'blocked') return 'blocked';
  if (t.expires_at && new Date(t.expires_at + 'T23:59:59+05:00').getTime() < Date.now()) return 'expired';
  return 'ok';
}

export function clearTenantCache() {
  cache.clear();
}

/** Casme/Avelis sayt webhook'lari qaysi mijozga tegishli (hozircha bitta). */
export async function getWebhookTenantId(): Promise<string | null> {
  const slug = process.env.WEBHOOK_TENANT_SLUG || 'casme';
  const { data } = await createAdminClient().from('tenants').select('id').eq('slug', slug).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}
