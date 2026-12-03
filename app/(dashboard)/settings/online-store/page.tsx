import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getCompanySettingsAction, getStorePageUrlAction } from '@/lib/actions/admin';
import { createClient } from '@/lib/supabase/server';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';
import { OnlineStoreForm } from '@/components/settings/online-store-form';
import { StorePageEditor } from '@/components/settings/store-page-editor';
import { OnlineProductsManager } from '@/components/settings/online-products-manager';

export const dynamic = 'force-dynamic';

export default async function OnlineStorePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  const supabase = await createClient();
  const [raw, storeUrl, countRes] = await Promise.all([
    getCompanySettingsAction() as Promise<Record<string, any>>,
    getStorePageUrlAction().catch(() => null),
    supabase.from('warehouse_stock').select('product_id', { count: 'exact', head: true }).gt('total_quantity', 0),
  ]);
  return (
    <SettingsSectionPage titleKey="set_online_store">
      <OnlineStoreForm
        initial={{
          catalogPublic: raw.catalog_public !== false,
          hours: raw.working_hours ?? '',
          mapUrl: raw.map_url ?? '',
          address: raw.company_address ?? null,
          phone: raw.company_phone ?? null,
          productCount: countRes.count ?? 0,
          lat: raw.geo_lat ?? null,
          lng: raw.geo_lng ?? null,
          schedule: raw.working_schedule ?? null,
        }}
      />
      <OnlineProductsManager />
      <StorePageEditor
        url={storeUrl}
        initialBio={raw.store_bio ?? ''}
        initialLinks={Array.isArray(raw.store_links) ? raw.store_links : []}
      />
    </SettingsSectionPage>
  );
}
