import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/lib/types/database.types';

export type UserRole = Database['public']['Enums']['user_role'];

export type CurrentUser = {
  id: string;
  role: UserRole;
  fullName: string;
  branchId: string | null;
  tillId: string | null;
  /** Mijoz (tenant) — har bir xodim bitta mijozga tegishli */
  tenantId: string | null;
  /** Merko bosh administratori (admin panel) */
  isSuperadmin: boolean;
  /** Yordamchi bosh admin ruxsatlari; null — to'liq (egasi). */
  superPerms: string[] | null;
  /** Kassada ulgurji narxda sotish huquqi (admin — doim) */
  canWholesale: boolean;
  /** Tan narxni ko'rish huquqi (admin — doim, boshqalar — belgilansa) */
  canSeeCost: boolean;
  /** Kassada smenani ochish/yopish: bosh admin har doim, boshqalar — ruxsat berilgan bo'lsa */
  canManageShift: boolean;
  /** Mahsulot qoldig'ini chiqarib yuborish (brak / noto'g'ri son) */
  canWriteOff: boolean;
};

/**
 * Joriy (cookie orqali autentifikatsiya qilingan) foydalanuvchini va
 * uning `profiles` jadvalidagi rolini birga qaytaradi.
 *
 * Foydalanuvchi tizimga kirmagan bo'lsa `null` qaytaradi — chaqiruvchi
 * (odatda requireRole()) buni tekshirib xato tashlaydi.
 */
/**
 * ⚡ Bitta so'rov (sahifa render) ichida natija keshlanadi (React cache):
 * layout, sahifa va undagi har bir action alohida-alohida Supabase'ga
 * (auth + profiles) bormaydi — birinchi chaqiruv natijasi qayta ishlatiladi.
 * Keyingi so'rovda kesh yangidan boshlanadi, shuning uchun xavfsizlik o'zgarmaydi.
 */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return null;
  }

  // Do'koni bitta bo'lgan biznesda admin bitta do'konga biriktirilgan bo'lsa ham — u butun biznes admini:
  // aks holda Kassalar, Do'konlar, API, Obuna, Billz'dan ko'chirish kabi bo'limlar yashirinib qoladi.
  let branchId: string | null = profile.branch_id;
  if (branchId && profile.role === 'admin') {
    const { count } = await supabase.from('branches').select('id', { count: 'exact', head: true }).eq('is_active', true);
    if ((count ?? 0) <= 1) branchId = null;
  }

  return {
    id: profile.id,
    role: profile.role,
    fullName: profile.full_name,
    branchId,
    tillId: profile.till_id,
    tenantId: (profile as any).tenant_id ?? null,
    isSuperadmin: (profile as any).is_superadmin === true,
    superPerms: Array.isArray((profile as any).super_perms) ? ((profile as any).super_perms as string[]) : null,
    canWholesale: profile.role === 'admin' || (profile as any).is_superadmin === true || (profile as any).can_wholesale === true,
    canSeeCost: profile.role === 'admin' || (profile as any).is_superadmin === true || (profile as any).can_see_cost === true,
    canManageShift:
      (profile.role === 'admin' && branchId === null) || (profile as any).is_superadmin === true || (profile as any).can_manage_shift === true,
    canWriteOff:
      (profile.role === 'admin' && branchId === null) || (profile as any).is_superadmin === true || (profile as any).can_write_off === true,
  };
});
