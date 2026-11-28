import { notFound } from 'next/navigation';
import { getTenantDetailAction } from '@/lib/actions/superadmin';
import { TenantDetail } from '@/components/superadmin/tenant-detail';
import { BASE_DOMAIN } from '@/lib/tenant/server';

export const dynamic = 'force-dynamic';

export default async function TenantPage({ params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/.test(params.id)) notFound();
  const data = await getTenantDetailAction(params.id);
  if (!data.tenant) notFound();
  return <TenantDetail data={data as any} baseDomain={BASE_DOMAIN} />;
}
