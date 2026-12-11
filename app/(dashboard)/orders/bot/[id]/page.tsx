import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getShopOrderSettings, listShopOrdersAction } from '@/lib/actions/shop-orders';
import { BotOrderDetail } from '@/components/orders/bot-orders-list';

export const dynamic = 'force-dynamic';

export default async function BotOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!['admin', 'menejer', 'operator', 'kassir'].includes(user.role)) redirect('/');
  const [orders, cfg] = await Promise.all([listShopOrdersAction(), getShopOrderSettings()]);
  const order = (orders as any[]).find((o) => o.id === id);
  if (!order) notFound();
  return <BotOrderDetail order={order} taxi={cfg.taxi} storeGeo={cfg.storeGeo} postServices={cfg.postServices} />;
}
