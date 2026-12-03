import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getCompanySettingsAction, getStorePageUrlAction } from '@/lib/actions/admin';
import Link from 'next/link';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { CompanyInfoForm } from '@/components/settings/company-info-form';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';

export default async function ReceiptSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  const raw = (await getCompanySettingsAction()) as Record<string, unknown>;
  const storeUrl = await getStorePageUrlAction().catch(() => null);
  const settings = Object.fromEntries(
    Object.entries(raw).filter(([k]) => k !== 'telegram_bot_token' && k !== 'sms_provider_config')
  ) as any;
  return (
    <SettingsSectionPage titleKey="set_receipt">
      <Link href="/settings/online-store" className="flex items-center gap-3 rounded-[24px] bg-rose/[0.06] px-5 py-4 text-[15px] text-rose">
        <span className="flex-1">{storeUrl ? 'QR → ' + storeUrl.replace(/^https?:\/\//, '') : ''}</span>
        <span className="font-semibold">Onlayn do&apos;kon →</span>
      </Link>
      <CompanyInfoForm settings={settings} mode="receipt" />
    </SettingsSectionPage>
  );
}
