import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getShopOrderSettings, listShopOrdersAction } from '@/lib/actions/shop-orders';
import { BotOrdersList } from '@/components/orders/bot-orders-list';

export const dynamic = 'force-dynamic';

export default async function BotOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!['admin', 'menejer', 'operator', 'kassir'].includes(user.role)) redirect('/');
  const [orders, cfg] = await Promise.all([listShopOrdersAction(), getShopOrderSettings()]);
  return <BotOrdersList orders={orders as any} taxi={cfg.taxi} storeGeo={cfg.storeGeo} />;
}
