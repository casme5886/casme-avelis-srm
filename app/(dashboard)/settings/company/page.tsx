import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getCompanySettingsAction } from '@/lib/actions/admin';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { CompanyInfoForm } from '@/components/settings/company-info-form';
import { LogoUploadForm } from '@/components/settings/logo-upload-form';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';

export default async function CompanySettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  // Maxfiy maydonlar (bot tokeni, SMS sozlamalari) brauzerga yuborilmaydi.
  const raw = (await getCompanySettingsAction()) as Record<string, unknown>;
  const settings = Object.fromEntries(
    Object.entries(raw).filter(([k]) => k !== 'telegram_bot_token' && k !== 'sms_provider_config')
  ) as any;
  return (
    <SettingsSectionPage titleKey="set_company">
      <SectionCard>
        <LogoUploadForm currentLogoUrl={settings.company_logo_url} />
      </SectionCard>
      <SectionCard>
        <CompanyInfoForm settings={settings} />
      </SectionCard>
    </SettingsSectionPage>
  );
}
