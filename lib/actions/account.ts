'use server';

import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth/get-current-user';

export type AccountSummary = {
  fullName: string;
  role: string;
  phone: string | null;
  branchId: string | null;
  branchName: string | null;
  companyName: string | null;
  branches: { id: string; name: string }[];
};

/** Profil varag'i va Sozlamalar sahifasi uchun qisqa ma'lumot (maxfiy maydonlarsiz). */
export async function getAccountSummaryAction(): Promise<AccountSummary | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();

  const [profileRes, companyRes, branchesRes] = await Promise.all([
    supabase.from('profiles').select('phone').eq('id', user.id).single(),
    supabase.from('company_settings').select('company_name').single(),
    supabase.from('branches').select('id, name').eq('is_active', true).order('name'),
  ]);

  const branches = (branchesRes.data ?? []) as { id: string; name: string }[];
  return {
    fullName: user.fullName,
    role: user.role,
    phone: (profileRes.data as any)?.phone ?? null,
    branchId: user.branchId,
    branchName: user.branchId ? (branches.find((b) => b.id === user.branchId)?.name ?? null) : null,
    companyName: (companyRes.data as any)?.company_name ?? null,
    branches: user.branchId ? branches.filter((b) => b.id === user.branchId) : branches,
  };
}
