import 'server-only';
import { headers } from 'next/headers';
import type { CurrentUser } from '@/lib/auth/get-current-user';
import { getTenantByHost, getTenantById, tenantAccess, type Tenant } from './server';

export type GateResult =
  | { ok: true; tenant: Tenant | null; limited?: boolean }
  | { ok: false; reason: 'wrong_tenant' | 'blocked' | 'expired' | 'no_tenant'; tenant: Tenant | null };

/**
 * Do'kon paneliga kirishdan oldin:
 *  - manzil (subdomen) shu xodimning mijoziga tegishlimi,
 *  - mijoz bloklanmaganmi, obuna muddati o'tmaganmi.
 * Noma'lum manzil (IP, localhost) — faqat obuna tekshiriladi.
 */
export async function checkTenantGate(user: CurrentUser): Promise<GateResult> {
  try {
    if (!user.tenantId) return { ok: false, reason: 'no_tenant', tenant: null };
    const host = (await headers()).get('x-forwarded-host') || (await headers()).get('host') || '';
    const hostTenant = host ? await getTenantByHost(host) : null;
    if (hostTenant && hostTenant.id !== user.tenantId) return { ok: false, reason: 'wrong_tenant', tenant: hostTenant };
    const tenant = hostTenant ?? (await getTenantById(user.tenantId));
    if (!tenant) return { ok: true, tenant: null };
    const access = tenantAccess(tenant);
    if (access === 'limited') return { ok: true, tenant, limited: true };
    if (access !== 'ok' && !user.isSuperadmin) return { ok: false, reason: access, tenant };
    return { ok: true, tenant };
  } catch (e) {
    // Tekshiruvning o'zi ishlamasa — ishni to'xtatmaymiz (masalan, migratsiyadan oldin).
    console.error('[tenant gate]', e instanceof Error ? e.message : e);
    return { ok: true, tenant: null };
  }
}
