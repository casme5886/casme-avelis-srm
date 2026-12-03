import { getMarketingAction } from '@/lib/actions/superadmin';
import { MarketingView } from '@/components/superadmin/marketing-view';

export const dynamic = 'force-dynamic';

export default async function MarketingPage() {
  const data = await getMarketingAction();
  return <MarketingView data={data} />;
}
