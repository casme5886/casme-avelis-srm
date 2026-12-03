import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listIntegrationConfigsAction } from '@/lib/actions/admin';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { IntegrationConfigPanel } from '@/components/settings/integration-config-panel';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';
import { MarketHubCard } from '@/components/settings/markethub-card';
import { marketHubStatusAction } from '@/lib/actions/markethub';

export default async function IntegrationSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  const [configs, mh] = await Promise.all([listIntegrationConfigsAction(), marketHubStatusAction()]);
  return (
    <SettingsSectionPage titleKey="set_apps">
      <MarketHubCard connected={mh.connected} lastUsed={mh.lastUsed} apiOn={mh.apiOn} />
      {configs.some((c) => !c.provider.endsWith('_webhook')) ? (
        <SectionCard>
          <IntegrationConfigPanel configs={configs} />
        </SectionCard>
      ) : null}
    </SettingsSectionPage>
  );
}
