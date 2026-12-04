import { listShoppersAction } from '@/lib/actions/superadmin';
import { ShoppersView } from '@/components/superadmin/shoppers-view';

export const dynamic = 'force-dynamic';

export default async function ShoppersPage() {
  const first = await listShoppersAction({});
  return <ShoppersView initial={first} />;
}
