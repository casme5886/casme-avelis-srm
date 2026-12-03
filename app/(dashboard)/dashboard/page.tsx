import { getCurrentUser } from "@/lib/auth/get-current-user";
import { getLowStockAction } from "@/lib/actions/warehouse";
import { getDashboardSummaryAction } from "@/lib/actions/reports";
import { listOrdersAction } from "@/lib/actions/orders";
import { listNotificationsAction } from "@/lib/actions/operations";
import { listPaymentMethodsAction } from "@/lib/actions/payment-methods";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { PaymentReminderCard } from "@/components/tenant/payment-reminder";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  // Bosh sahifadagi statistika barcha xodimlarga (admin ko'radigan bilan bir xil).
  const isManager = !!user;

  const [lowStock, summary, recentOrders, notifications, paymentMethods] =
    await Promise.all([
      getLowStockAction().catch(() => []),
      isManager
        ? getDashboardSummaryAction().catch(() => null)
        : Promise.resolve(null),
      listOrdersAction({ limit: 5 }).catch(() => []),
      listNotificationsAction().catch(() => []),
      listPaymentMethodsAction().catch(() => []),
    ]);

  return (
    <>
      <PaymentReminderCard />
      <InstallAppCard className="mb-4" />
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
    </>
  );
}
