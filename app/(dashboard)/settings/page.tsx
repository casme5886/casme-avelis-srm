import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getAccountSummaryAction } from '@/lib/actions/account';
import { SettingsHub } from '@/components/settings/settings-hub';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const account = await getAccountSummaryAction();
  return <SettingsHub account={account} isAdmin={user.role === 'admin'} globalAdmin={user.role === 'admin' && !user.branchId} isSuperadmin={user.isSuperadmin} />;
}
