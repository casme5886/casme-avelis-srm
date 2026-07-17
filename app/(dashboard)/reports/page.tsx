import { getDashboardSummaryAction } from '@/lib/actions/reports';
import { listPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { ReportsHubBody } from '@/components/reports/reports-hub-body';

export default async function ReportsHubPage() {
  const [summary, paymentMethods] = await Promise.all([
    getDashboardSummaryAction().catch(() => null),
    listPaymentMethodsAction().catch(() => []),
  ]);

  return <ReportsHubBody summary={summary} paymentMethods={paymentMethods} />;
}
