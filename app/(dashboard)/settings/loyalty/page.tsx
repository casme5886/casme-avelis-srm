import { getLoyaltySettingsAction } from '@/lib/actions/loyalty';
import { LoyaltyView } from '@/components/settings/loyalty-view';

export const dynamic = 'force-dynamic';

export default async function LoyaltyPage() {
  const data = await getLoyaltySettingsAction();
  return <LoyaltyView data={data} />;
}
