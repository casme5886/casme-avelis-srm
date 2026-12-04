import { listShoppersAction } from '@/lib/actions/superadmin';
import { ShoppersView } from '@/components/superadmin/shoppers-view';

export const dynamic = 'force-dynamic';

export default async function ShoppersPage(props: { searchParams: Promise<{ tenant?: string }> }) {
  const sp = await props.searchParams;
  const tenant = sp.tenant && /^[0-9a-f-]{36}$/.test(sp.tenant) ? sp.tenant : '';
  const first = await listShoppersAction({ tenantId: tenant || undefined });
  return <ShoppersView initial={first} initialTenant={tenant} />;
}
