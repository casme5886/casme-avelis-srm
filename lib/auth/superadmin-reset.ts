import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Favqulodda: bosh admin parolini Coolify orqali tiklash.
 * SUPERADMIN_RESET_PASSWORD (kamida 6 belgi) o'rnatilsa, server ishga
 * tushganda bosh admin(lar) paroli shu qiymatga o'rnatiladi. Kirgandan keyin
 * bu o'zgaruvchini Coolify'dan o'chirish kerak.
 */
export async function applySuperadminPasswordReset() {
  const pw = (process.env.SUPERADMIN_RESET_PASSWORD || '').trim();
  if (!pw) return;
  if (pw.length < 6) {
    console.log(`[superadmin] SUPERADMIN_RESET_PASSWORD juda qisqa (${pw.length} belgi) — kamida 6 belgi kerak, parol o'zgartirilmadi`);
    return;
  }
  const db = createAdminClient();
  const { data } = await db.from('profiles').select('id').eq('is_superadmin', true);
  if (!data?.length) console.log('[superadmin] bosh admin topilmadi');
  for (const p of (data ?? []) as { id: string }[]) {
    const { error } = await db.auth.admin.updateUserById(p.id, { password: pw });
    console.log('[superadmin] parol tiklandi' + (error ? `: XATO ${error.message}` : ' — SUPERADMIN_RESET_PASSWORD ni endi Coolify\'dan o\'chiring'));
  }
}
