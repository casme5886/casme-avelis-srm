import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getStoresOverviewAction } from '@/lib/actions/stores';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { StoresManager } from '@/components/settings/stores-manager';

export default async function StoresSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' || user.branchId) return <AdminOnlyCard />;
  const overview = await getStoresOverviewAction();
  return <StoresManager overview={overview} />;
}
