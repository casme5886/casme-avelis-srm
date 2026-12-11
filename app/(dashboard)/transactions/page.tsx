import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getAccountSummaryAction } from '@/lib/actions/account';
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
    online: sp.online === '1' || undefined,
  };

  const [{ rows, truncated }, options, user, account] = await Promise.all([
    listTransactionsAction(filters),
    getTransactionFilterOptionsAction(),
    getCurrentUser(),
    getAccountSummaryAction().catch(() => null),
  ]);

  return (
    <TransactionsView
      rows={rows}
      truncated={truncated}
      filters={filters}
      options={options}
      account={user ? { fullName: user.fullName, storeName: account?.branchName ?? account?.companyName ?? null } : null}
    />
  );
}
