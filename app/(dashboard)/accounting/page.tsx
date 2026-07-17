import { listAccountingPeriodsAction, getAccountingDashboardAction } from '@/lib/actions/accounting';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { AccountingBody } from '@/components/accounting/accounting-body';
import { redirect } from 'next/navigation';

export default async function AccountingPage() {
  const [periods, user] = await Promise.all([listAccountingPeriodsAction(), getCurrentUser()]);
  if (!user) redirect('/login');

  const isAdmin = user.role === 'admin';
  const openPeriod = periods.find((p: any) => p.status === 'open');

  const dashboard = openPeriod
    ? await getAccountingDashboardAction({
        periodStart: openPeriod.period_start,
        periodEnd: openPeriod.period_end,
      }).catch(() => null)
    : null;

  return <AccountingBody periods={periods} dashboard={dashboard} isAdmin={isAdmin} />;
}
