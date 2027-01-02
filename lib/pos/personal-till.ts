import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

/** Biznes kassalar bilan ishlaydimi (false — har bir xodim o'z shaxsiy kassasida sotadi). */
export async function tillsEnabled(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from('company_settings').select('use_tills').maybeSingle();
  return (data as { use_tills?: boolean } | null)?.use_tills !== false;
}

/**
 * Xodimning shu filialdagi shaxsiy kassasi (ko'rinmas). Yo'q bo'lsa yaratadi.
 * Kassalar o'chirilgan rejimda smena va savdolar shu kassaga yoziladi — xodim
 * hech qaysi kassaga biriktirilmasdan o'z nomidan sotadi.
 */
export async function ensurePersonalTill(
  user: { id: string; fullName: string; tenantId: string | null },
  branchId: string,
): Promise<string | null> {
  if (!user.tenantId) return null;
  const admin = createAdminClient(user.tenantId);
  const { data: found } = await admin
    .from('tills')
    .select('id, is_active')
    .eq('tenant_id', user.tenantId)
    .eq('owner_profile_id', user.id)
    .eq('branch_id', branchId)
    .maybeSingle();
  if (found) {
    if (!(found as any).is_active) await admin.from('tills').update({ is_active: true }).eq('id', (found as any).id);
    return (found as any).id as string;
  }
  const { data: made, error } = await admin
    .from('tills')
    .insert({ tenant_id: user.tenantId, branch_id: branchId, name: user.fullName || 'Xodim', is_active: true, owner_profile_id: user.id })
    .select('id')
    .single();
  if (error) {
    // Parallel so'rov allaqachon yaratgan bo'lsa
    const { data: again } = await admin.from('tills').select('id').eq('tenant_id', user.tenantId).eq('owner_profile_id', user.id).eq('branch_id', branchId).maybeSingle();
    return ((again as any)?.id as string) ?? null;
  }
  return (made as any).id as string;
}
