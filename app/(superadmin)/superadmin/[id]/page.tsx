import { notFound } from 'next/navigation';
import { getTenantDetailAction, getTenantStatsAction } from '@/lib/actions/superadmin';
import { TenantDetail } from '@/components/superadmin/tenant-detail';
import { TenantStats } from '@/components/superadmin/tenant-stats';
import { BASE_DOMAIN } from '@/lib/tenant/server';

export const dynamic = 'force-dynamic';

export default async function TenantPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(params.id)) notFound();
  const [data, stats] = await Promise.all([getTenantDetailAction(params.id), getTenantStatsAction(params.id).catch(() => null)]);
  if (!data.tenant) notFound();
  return (
    <div className="space-y-4">
      <TenantDetail data={data as any} baseDomain={BASE_DOMAIN} />
      {stats && <TenantStats s={stats} />}
    </div>
  );
}
