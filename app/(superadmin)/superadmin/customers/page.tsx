import { getBotStatsAction, listCatalogStoresAction } from '@/lib/actions/superadmin';
import { BotCustomersView } from '@/components/superadmin/bot-customers-view';

export const dynamic = 'force-dynamic';

export default async function BotCustomersPage() {
  const [stats, stores] = await Promise.all([getBotStatsAction(), listCatalogStoresAction()]);
  return <BotCustomersView stats={stats} stores={stores} />;
}
