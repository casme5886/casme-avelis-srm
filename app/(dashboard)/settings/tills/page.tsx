import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listAllBranchesAction, listAllTillsAction, getUseTillsAction } from '@/lib/actions/employees';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { TillsManager } from '@/components/settings/tills-manager';

export default async function TillsSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' || user.branchId) return <AdminOnlyCard />;
  const [branches, tills, useTills] = await Promise.all([listAllBranchesAction(), listAllTillsAction(), getUseTillsAction()]);
  return <TillsManager branches={(branches as any[]).filter((b) => b.is_active)} tills={tills as any[]} useTills={useTills} />;
}
