import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getCompanySettingsAction } from '@/lib/actions/admin';
import { createClient } from '@/lib/supabase/server';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';
import { OnlineStoreForm } from '@/components/settings/online-store-form';
import { LogoUploadForm } from '@/components/settings/logo-upload-form';
import { ShopOrdersForm } from '@/components/settings/shop-orders-form';
import { getShopOrderSettings } from '@/lib/actions/shop-orders';


export const dynamic = 'force-dynamic';

export default async function OnlineStorePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') return <AdminOnlyCard />;
  const supabase = await createClient();
  const [raw, countRes, shop, tenantRes] = await Promise.all([
    getCompanySettingsAction() as Promise<Record<string, any>>,
    supabase.from('warehouse_stock').select('product_id', { count: 'exact', head: true }).gt('total_quantity', 0),
    getShopOrderSettings(),
    supabase.from('tenants').select('modules').maybeSingle(),
  ]);
  const shopAvailable = (tenantRes.data as { modules?: Record<string, boolean> } | null)?.modules?.online_orders !== false;
  return (
    <SettingsSectionPage titleKey="set_online_store">
      <SectionCard>
        <LogoUploadForm currentLogoUrl={raw.company_logo_url ?? null} companyName={raw.company_name ?? null} />
      </SectionCard>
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
          name: raw.company_name ?? null,
          category: raw.store_category ?? null,
        }}
      />
      <SectionCard>
        <ShopOrdersForm initial={shop} available={shopAvailable} />
      </SectionCard>
    </SettingsSectionPage>
  );
}
