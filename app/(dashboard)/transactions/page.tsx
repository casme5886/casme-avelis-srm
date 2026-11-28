import { listTransactionsAction, getTransactionFilterOptionsAction } from '@/lib/actions/transactions';
import { TransactionsView } from '@/components/transactions/transactions-view';
import { isDateKey, storeTodayKey } from '@/lib/utils/store-date';

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const today = storeTodayKey();
  const from = isDateKey(sp.from) ? sp.from : today;
  const to = isDateKey(sp.to) ? sp.to : from;
  const num = (v?: string) => (v && !Number.isNaN(Number(v)) ? Number(v) : undefined);

  const filters = {
    from,
    to,
    warehouseId: sp.wh || undefined,
    paymentType: sp.pay || undefined,
    cashierId: sp.seller || undefined,
    amountMin: num(sp.min),
    amountMax: num(sp.max),
  };

  const [{ rows, truncated }, options] = await Promise.all([
    listTransactionsAction(filters),
    getTransactionFilterOptionsAction(),
  ]);

  return <TransactionsView rows={rows} truncated={truncated} filters={filters} options={options} />;
}
