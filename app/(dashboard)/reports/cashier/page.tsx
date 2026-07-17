import { getCashierReportAction } from '@/lib/actions/reports';
import { CashierReportBody } from '@/components/reports/cashier-report-body';

export default async function CashierReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; page?: string }>;
}) {
  const { from, to, page } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const { data, pagination } = await getCashierReportAction({
    fromDate: from ?? monthStart,
    toDate: to ?? today,
    page: Number(page) || 1,
  });

  const exportData = data.map((s: any) => ({
    Kassir: s.profiles?.full_name,
    Kassa: s.tills?.name,
    Boshlanish: s.started_at,
    Yakunlanish: s.ended_at,
    'Boshlang\'ich': s.opening_cash,
    Yopilish: s.closing_cash,
    Kutilgan: s.expected_cash,
    Farq: s.cash_difference,
  }));

  return (
    <CashierReportBody data={data} exportData={exportData} pagination={pagination} fromDate={from} toDate={to} />
  );
}
