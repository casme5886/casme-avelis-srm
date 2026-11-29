'use server';

import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-role';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateKey } from '@/lib/api/auth';
import { getTenantById } from '@/lib/tenant/server';
import { moduleInPlan, TRIAL_PLAN } from '@/lib/tenant/plans';

export type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  created_at: string;
  last_used_at: string | null;
};

export async function listApiKeysAction() {
  const user = await requireRole(['admin']);
  const tenant = user.tenantId ? await getTenantById(user.tenantId) : null;
  const v = tenant?.modules?.api;
  const enabled = typeof v === 'boolean' ? v : !!tenant && (tenant.plan_name === TRIAL_PLAN || moduleInPlan('api', tenant.plan_name));
  const { data } = await createAdminClient(user.tenantId ?? undefined)
    .from('api_keys')
    .select('id, name, prefix, scopes, created_at, last_used_at')
    .eq('tenant_id', user.tenantId)
    .is('revoked_at', null)
    .order('created_at', { ascending: false });
  return { enabled, keys: (data ?? []) as ApiKeyRow[] };
}

/** Yangi kalit — to'liq kalit FAQAT shu javobda qaytadi (bazada xeshi). */
export async function createApiKeyAction(input: { name: string; write: boolean }) {
  const user = await requireRole(['admin']);
  const name = input.name.trim().slice(0, 60);
  if (!name) return { error: 'Kalit nomini yozing' };
  const db = createAdminClient(user.tenantId ?? undefined);
  const { count } = await db.from('api_keys').select('id', { count: 'exact', head: true }).eq('tenant_id', user.tenantId).is('revoked_at', null);
  if ((count ?? 0) >= 10) return { error: "Ko'pi bilan 10 ta faol kalit" };
  const k = generateKey();
  const { error } = await db.from('api_keys').insert({
    tenant_id: user.tenantId,
    name,
    prefix: k.prefix,
    key_hash: k.hash,
    scopes: input.write ? ['read', 'write'] : ['read'],
    created_by: user.id,
  });
  if (error) return { error: error.message };
  revalidatePath('/settings/api');
  return { ok: true, key: k.key };
}

export async function revokeApiKeyAction(id: string) {
  const user = await requireRole(['admin']);
  const { error } = await createAdminClient(user.tenantId ?? undefined)
    .from('api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', user.tenantId);
  if (error) return { error: error.message };
  revalidatePath('/settings/api');
  return { ok: true };
}
