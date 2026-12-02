import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getProfitReportAction } from '@/lib/actions/reports';
import { ProfitReportBody } from '@/components/reports/profit-report-body';

export default async function ProfitReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const viewer = await getCurrentUser();
  if (!viewer?.canSeeCost) redirect('/reports');
  const { from, to } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const { byChannel, totals, totalExpenses, netProfit } = await getProfitReportAction({
    fromDate: from ?? monthStart,
    toDate: to ?? today,
  });

  const chartData = Object.entries(byChannel).map(([channel, v]: [string, any]) => ({
    channel,
    profit: Math.round(v.profit),
  }));

  const exportData = Object.entries(byChannel).map(([channel, v]: [string, any]) => ({
    Kanal: channel,
    Daromad: v.revenue,
    Tannarx: v.cost,
    'Yalpi foyda': v.profit,
  }));
  exportData.push({ Kanal: 'JAMI', Daromad: totals.revenue, Tannarx: totals.cost, 'Yalpi foyda': totals.profit });
  exportData.push({ Kanal: 'Operatsion xarajatlar', Daromad: 0, Tannarx: 0, 'Yalpi foyda': -totalExpenses });
  exportData.push({ Kanal: 'SOF FOYDA', Daromad: 0, Tannarx: 0, 'Yalpi foyda': netProfit });

  return (
    <ProfitReportBody
      byChannel={byChannel}
      chartData={chartData}
      exportData={exportData}
      totals={totals}
      totalExpenses={totalExpenses}
      netProfit={netProfit}
      fromDate={from}
      toDate={to}
    />
  );
}
