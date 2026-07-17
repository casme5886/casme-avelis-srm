import { listOrdersAction } from '@/lib/actions/orders';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { OrdersHeader } from '@/components/orders/orders-header';
import { OrdersExplorer } from '@/components/orders/orders-explorer';

export async function OrdersPageBody({ channel }: { channel: 'casme' | 'avelis' }) {
  const [orders, user] = await Promise.all([
    listOrdersAction({ channel, limit: 200 }),
    getCurrentUser(),
  ]);

  const canManage = user?.role === 'admin' || user?.role === 'menejer' || user?.role === 'operator';

  const totalRevenue = orders.reduce((s: number, o: any) => s + Number(o.total_amount), 0);
  const processingCount = orders.filter((o: any) => o.status === 'new' || o.status === 'processing').length;
  const completedCount = orders.filter((o: any) => o.status === 'completed').length;

  return (
    <div className="space-y-6 animate-fade-in">
      <OrdersHeader
        channel={channel}
        totalCount={orders.length}
        totalRevenue={totalRevenue}
        processingCount={processingCount}
        completedCount={completedCount}
      />

      <OrdersExplorer orders={orders as any} canManage={canManage} />
    </div>
  );
}
