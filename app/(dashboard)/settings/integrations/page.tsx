import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listIntegrationConfigsAction } from '@/lib/actions/admin';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { IntegrationConfigPanel } from '@/components/settings/integration-config-panel';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';

export default async function IntegrationSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  const configs = await listIntegrationConfigsAction();
  return (
    <SettingsSectionPage titleKey="set_apps">
      <SectionCard>
        <IntegrationConfigPanel configs={configs} />
      </SectionCard>
    </SettingsSectionPage>
  );
}
