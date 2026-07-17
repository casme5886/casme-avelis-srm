import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getLowStockAction } from '@/lib/actions/warehouse';
import { getDashboardSummaryAction } from '@/lib/actions/reports';
import { listOrdersAction } from '@/lib/actions/orders';
import { listNotificationsAction } from '@/lib/actions/operations';
import { listPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { DashboardView } from '@/components/dashboard/dashboard-view';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const isManager = user?.role === 'admin' || user?.role === 'menejer';

  const [lowStock, summary, recentOrders, notifications, paymentMethods] = await Promise.all([
    getLowStockAction().catch(() => []),
    isManager ? getDashboardSummaryAction().catch(() => null) : Promise.resolve(null),
    listOrdersAction({ limit: 5 }).catch(() => []),
    listNotificationsAction().catch(() => []),
    listPaymentMethodsAction().catch(() => []),
  ]);

  return (
    <DashboardView
      fullName={user?.fullName}
      role={user?.role}
      isManager={isManager}
      summary={summary}
      recentOrders={recentOrders as any[]}
      notifications={notifications as any[]}
      lowStock={lowStock as any[]}
      paymentMethods={paymentMethods}
    />
  );
}
