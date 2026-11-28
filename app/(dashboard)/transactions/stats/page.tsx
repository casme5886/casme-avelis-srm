import { getTransactionStatsAction } from '@/lib/actions/transactions';
import { listPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { TransactionStatsView } from '@/components/transactions/transaction-stats-view';
import { isDateKey, storeTodayKey } from '@/lib/utils/store-date';

export default async function TransactionStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const today = storeTodayKey();
  const from = isDateKey(sp.from) ? sp.from : today;
  const to = isDateKey(sp.to) ? sp.to : from;

  const [stats, paymentMethods] = await Promise.all([
    getTransactionStatsAction({ from, to }),
    listPaymentMethodsAction().catch(() => []),
  ]);

  const labels: Record<string, string> = {};
  (paymentMethods as any[]).forEach((pm) => (labels[pm.code] = pm.display_name));

  return <TransactionStatsView stats={stats} from={from} to={to} paymentLabels={labels} />;
}
