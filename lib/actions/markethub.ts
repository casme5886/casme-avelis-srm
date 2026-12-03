'use server';

import { requireRole } from '@/lib/auth/require-role';
import { createAdminClient } from '@/lib/supabase/admin';
import { apiModuleOn } from '@/lib/api/auth';
import { getTenantById } from '@/lib/tenant/server';
import { CONNECT_TTL_MIN, MARKETHUB_APP, hashCode, markethubLink, markethubWebLink, newConnectCode } from '@/lib/integrations/markethub';

/** Ilovalar → MarketHub: bir martalik ulash havolasini yaratadi (10 daqiqa amal qiladi). */
export async function connectMarketHubAction(mode: 'web' | 'telegram' = 'web'): Promise<{ url?: string; error?: string }> {
  const user = await requireRole(['admin']);
  if (!user.tenantId) return { error: 'Biznes topilmadi' };
  const tenant = await getTenantById(user.tenantId);
  if (!tenant) return { error: 'Biznes topilmadi' };
  if (!apiModuleOn(tenant)) return { error: "MarketHub ulanishi uchun tarifingizda API moduli yoqilgan bo'lishi kerak. Merko qo'llab-quvvatlash xizmatiga yozing." };
  const code = newConnectCode();
  const db = createAdminClient(user.tenantId);
  const { error } = await db.from('integration_connect_codes').insert({
    code_hash: hashCode(code),
    tenant_id: user.tenantId,
    app: MARKETHUB_APP,
    created_by: user.id,
    expires_at: new Date(Date.now() + CONNECT_TTL_MIN * 60_000).toISOString(),
  } as any);
  if (error) return { error: error.message };
  return { url: mode === 'telegram' ? markethubLink(code) : markethubWebLink(code) };
}

/** Ilovalar sahifasi uchun: MarketHub ulanganmi (faol "MarketHub" kaliti bormi). */
export async function marketHubStatusAction(): Promise<{ connected: boolean; lastUsed: string | null; apiOn: boolean }> {
  const user = await requireRole(['admin']);
  const db = createAdminClient(user.tenantId);
  const tenant = user.tenantId ? await getTenantById(user.tenantId) : null;
  const { data } = await db
    .from('api_keys')
    .select('last_used_at')
    .eq('tenant_id', user.tenantId)
    .eq('name', 'MarketHub')
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(1);
  const row = (data ?? [])[0] as { last_used_at: string | null } | undefined;
  return { connected: !!row, lastUsed: row?.last_used_at ?? null, apiOn: !!tenant && apiModuleOn(tenant) };
}

/** MarketHub ulanishini uzish — uning API kalitlari bekor qilinadi. */
export async function disconnectMarketHubAction(): Promise<{ ok?: true; error?: string }> {
  const user = await requireRole(['admin']);
  const db = createAdminClient(user.tenantId);
  const { error } = await db
    .from('api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('tenant_id', user.tenantId)
    .eq('name', 'MarketHub')
    .is('revoked_at', null);
  return error ? { error: error.message } : { ok: true };
}
