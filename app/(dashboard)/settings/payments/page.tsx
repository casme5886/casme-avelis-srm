import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { PaymentMethodsPanel } from '@/components/settings/payment-methods-panel';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';

export default async function PaymentSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  const methods = await listPaymentMethodsAction();
  return (
    <SettingsSectionPage titleKey="set_payments">
      <SectionCard>
        <PaymentMethodsPanel methods={methods} />
      </SectionCard>
    </SettingsSectionPage>
  );
}
