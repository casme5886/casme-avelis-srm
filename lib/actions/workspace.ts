'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { BASE_DOMAIN, SYSTEM_TENANT_SLUG } from '@/lib/tenant/server';
import { getCurrentUser } from '@/lib/auth/get-current-user';

/**
 * Kirish havolasi bo'yicha biznesni topish (Billz uslubidagi kirish).
 * Masalan "lola" → https://lola.merko.uz/login. Biznesning o'z domeni
 * bo'lsa — o'sha manzilga yo'naltiriladi.
 */
export async function findWorkspaceAction(
  raw: string
): Promise<{ url: string; name: string; slug: string; id: string } | { error: 'not_found' | 'blocked' | 'empty' }> {
  const input = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!input) return { error: 'empty' };

  const db = createAdminClient();
  type Row = { id: string; slug: string; name: string; status: string; domains: string[] | null; is_demo?: boolean };
  let tenant = null as Row | null;

  // Merko bosh admini ham shu sahifadan kiradi — lekin oddiy so'z bilan emas,
  // faqat egasi biladigan maxfiy kod bilan (Coolify: ADMIN_ENTRY_CODE).
  // Kod o'rnatilmagan bo'lsa, bu yo'l butunlay yopiq.
  const adminCode = (process.env.ADMIN_ENTRY_CODE || '').trim().toLowerCase();
  if (adminCode.length >= 8 && input === adminCode) {
    return { url: '/superadmin', name: 'Merko', slug: '', id: 'admin' };
  }

  const suffix = `.${BASE_DOMAIN}`;
  const slug = input.endsWith(suffix) ? input.slice(0, -suffix.length) : input;
  if (/^[a-z0-9-]{2,40}$/.test(slug)) {
    const { data } = await db.from('tenants').select('id, slug, name, status, domains, is_demo').eq('slug', slug).maybeSingle();
    tenant = (data as Row | null) ?? null;
  }
  if (!tenant && input.includes('.')) {
    const { data } = await db.from('tenants').select('id, slug, name, status, domains, is_demo').contains('domains', [input]).maybeSingle();
    tenant = (data as Row | null) ?? null;
  }
  if (!tenant || tenant.slug === SYSTEM_TENANT_SLUG || tenant.is_demo) return { error: 'not_found' };
  if (tenant.status === 'blocked') return { error: 'blocked' };

  const host = tenant.domains?.find(Boolean) || `${tenant.slug}.${BASE_DOMAIN}`;
  return { url: `https://${host}/login`, name: tenant.name, slug: tenant.slug, id: tenant.id };
}

/** Kirgandan keyin: xodim haqiqatan tanlangan biznesga tegishlimi. */
export async function checkWorkspaceMemberAction(tenantId: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  if (tenantId === 'admin') return { ok: user.isSuperadmin };
  return { ok: user.isSuperadmin || user.tenantId === tenantId };
}
