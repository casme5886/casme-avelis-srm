import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getCompanySettingsAction, getStorePageUrlAction } from '@/lib/actions/admin';
import { StorePageEditor } from '@/components/settings/store-page-editor';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { CompanyInfoForm } from '@/components/settings/company-info-form';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';

export default async function ReceiptSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  const raw = (await getCompanySettingsAction()) as Record<string, unknown>;
  const storeUrl = await getStorePageUrlAction({ ignoreEnabled: true }).catch(() => null);
  const settings = Object.fromEntries(
    Object.entries(raw).filter(([k]) => k !== 'telegram_bot_token' && k !== 'sms_provider_config')
  ) as any;
  return (
    <SettingsSectionPage titleKey="set_receipt">
      <StorePageEditor
        url={storeUrl}
        initialEnabled={raw.store_page_enabled !== false}
        initialBio={(raw.store_bio as string) ?? ''}
        initialLinks={Array.isArray(raw.store_links) ? (raw.store_links as any) : []}
      />
      <CompanyInfoForm settings={settings} mode="receipt" />
    </SettingsSectionPage>
  );
}
