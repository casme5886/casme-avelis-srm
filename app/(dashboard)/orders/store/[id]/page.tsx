import { notFound } from 'next/navigation';
import { listStoreOrdersAction } from '@/lib/actions/orders';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { OrdersHeader } from '@/components/orders/orders-header';
import { OrdersExplorer } from '@/components/orders/orders-explorer';

export default async function StoreOrdersPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [{ store, orders }, user] = await Promise.all([listStoreOrdersAction(params.id), getCurrentUser()]);
  if (!store) notFound();

  const canManage = user?.role === 'admin' || user?.role === 'menejer' || user?.role === 'operator';
  const totalRevenue = orders.reduce((s: number, o: any) => s + Number(o.total_amount), 0);
  const processingCount = orders.filter((o: any) => o.status === 'new' || o.status === 'processing').length;
  const completedCount = orders.filter((o: any) => o.status === 'completed').length;

  return (
    <div className="space-y-6 animate-fade-in">
      <OrdersHeader
        title={(store as any).name}
        totalCount={orders.length}
        totalRevenue={totalRevenue}
        processingCount={processingCount}
        completedCount={completedCount}
      />
      <OrdersExplorer orders={orders as any} canManage={canManage} />
    </div>
  );
}
