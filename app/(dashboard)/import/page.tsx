import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createClient } from '@/lib/supabase/server';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { ImportWizard } from '@/components/import/import-wizard';

export const dynamic = 'force-dynamic';

export default async function ImportPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' && user.role !== 'menejer') return <AdminOnlyCard />;
  const supabase = await createClient();
  let q = supabase.from('warehouses').select('id, name').eq('is_active', true).order('created_at');
  if (user.branchId) q = q.eq('branch_id', user.branchId);
  const { data } = await q;
  return <ImportWizard warehouses={(data ?? []) as { id: string; name: string }[]} />;
}
