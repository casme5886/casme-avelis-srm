'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { BASE_DOMAIN } from '@/lib/tenant/server';

/**
 * Kirish havolasi bo'yicha biznesni topish (Billz uslubidagi kirish).
 * Masalan "lola" → https://lola.merko.uz/login. Biznesning o'z domeni
 * bo'lsa — o'sha manzilga yo'naltiriladi.
 */
export async function findWorkspaceAction(raw: string): Promise<{ url: string; name: string } | { error: 'not_found' | 'blocked' | 'empty' }> {
  const input = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!input) return { error: 'empty' };

  const db = createAdminClient();
  type Row = { slug: string; name: string; status: string; domains: string[] | null };
  let tenant = null as Row | null;

  const suffix = `.${BASE_DOMAIN}`;
  const slug = input.endsWith(suffix) ? input.slice(0, -suffix.length) : input;
  if (/^[a-z0-9-]{2,40}$/.test(slug)) {
    const { data } = await db.from('tenants').select('slug, name, status, domains').eq('slug', slug).maybeSingle();
    tenant = (data as Row | null) ?? null;
  }
  if (!tenant && input.includes('.')) {
    const { data } = await db.from('tenants').select('slug, name, status, domains').contains('domains', [input]).maybeSingle();
    tenant = (data as Row | null) ?? null;
  }
  if (!tenant) return { error: 'not_found' };
  if (tenant.status === 'blocked') return { error: 'blocked' };

  const host = tenant.domains?.find(Boolean) || `${tenant.slug}.${BASE_DOMAIN}`;
  return { url: `https://${host}/login`, name: tenant.name };
}
