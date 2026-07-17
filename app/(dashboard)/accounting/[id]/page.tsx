import { getPeriodHistoryAction, getPeriodAuditTrailAction, getAccountingDashboardAction } from '@/lib/actions/accounting';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { PeriodDetailBody } from '@/components/accounting/period-detail-body';
import { redirect } from 'next/navigation';

export default async function PeriodDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [period, auditTrail, user] = await Promise.all([
    getPeriodHistoryAction(id),
    getPeriodAuditTrailAction(id),
    getCurrentUser(),
  ]);

  if (!user) redirect('/login');

  const dashboard = await getAccountingDashboardAction({
    periodStart: period.period_start,
    periodEnd: period.period_end,
  }).catch(() => null);

  return (
    <PeriodDetailBody period={period} dashboard={dashboard} auditTrail={auditTrail} isAdmin={user.role === 'admin'} />
  );
}
