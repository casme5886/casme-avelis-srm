import { getEmployeePerformanceAction } from '@/lib/actions/reports';
import { EmployeePerformanceBody } from '@/components/reports/employee-performance-body';

export default async function EmployeePerformancePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; page?: string }>;
}) {
  const { from, to, page } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const { data: employees, pagination } = await getEmployeePerformanceAction({
    fromDate: from ?? monthStart,
    toDate: to ?? today,
    page: Number(page) || 1,
  });

  const chartData = employees
    .slice(0, 10)
    .map((e: any) => ({ name: e.name, sales: Math.round(e.totalSales) }));
  const exportData = employees.map((e: any) => ({
    Xodim: e.name,
    'Buyurtmalar soni': e.orderCount,
    'Jami savdo': e.totalSales,
  }));

  return (
    <EmployeePerformanceBody
      employees={employees}
      chartData={chartData}
      exportData={exportData}
      pagination={pagination}
      fromDate={from}
      toDate={to}
    />
  );
}
