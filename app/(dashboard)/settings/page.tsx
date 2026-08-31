import { getCompanySettingsAction, listIntegrationConfigsAction } from '@/lib/actions/admin';
import { listPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { listAllBranchesAction, listAllTillsAction } from '@/lib/actions/employees';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { SettingsBody } from '@/components/settings/settings-body';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { redirect } from 'next/navigation';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  if (user.role !== 'admin') {
    return <AdminOnlyCard />;
  }

  const [settings, integrations, paymentMethods, branches, tills] = await Promise.all([
    getCompanySettingsAction(),
    listIntegrationConfigsAction(),
    listPaymentMethodsAction(),
    listAllBranchesAction(),
    listAllTillsAction(),
  ]);

  return (
    <SettingsBody
      settings={settings}
      integrations={integrations}
      paymentMethods={paymentMethods}
      branches={branches}
      tills={tills}
    />
  );
}
