import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/** Bosh admin harakatini jurnalga yozadi (xato bo'lsa ham asosiy ishni to'xtatmaydi). */
export async function logSuperAction(actor: { id: string; fullName?: string | null }, action: string, tenantId?: string | null, details?: string) {
  try {
    await createAdminClient()
      .from('superadmin_audit')
      .insert({ actor_id: actor.id, actor_name: actor.fullName ?? null, tenant_id: tenantId ?? null, action, details: details ?? null } as any);
  } catch {
    /* jurnal ixtiyoriy */
  }
}
