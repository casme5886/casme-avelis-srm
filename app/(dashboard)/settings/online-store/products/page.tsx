import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';
import { OnlineProductsManager } from '@/components/settings/online-products-manager';

export default async function OnlineStoreProductsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  return (
    <SettingsSectionPage titleKey="op_title" backHref="/settings/online-store">
      <OnlineProductsManager />
    </SettingsSectionPage>
  );
}
