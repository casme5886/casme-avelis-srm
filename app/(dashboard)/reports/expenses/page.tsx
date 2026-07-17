import { getExpenseReportAction } from '@/lib/actions/reports';
import { listExpenseCategoriesAction } from '@/lib/actions/commerce';
import { ExpenseReportBody } from '@/components/reports/expense-report-body';

export default async function ExpenseReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; page?: string; categoryId?: string }>;
}) {
  const { from, to, page, categoryId } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const [{ data, byCategory, pagination }, categories] = await Promise.all([
    getExpenseReportAction({
      fromDate: from ?? monthStart,
      toDate: to ?? today,
      categoryId: categoryId || undefined,
      page: Number(page) || 1,
    }),
    listExpenseCategoriesAction(),
  ]);

  const chartData = Object.entries(byCategory).map(([category, amount]) => ({ category, amount }));
  const totalAmount = Object.values(byCategory).reduce((s, v) => s + v, 0);
  const exportData = data.map((e: any) => ({
    Sana: e.expense_date,
    Kategoriya: e.expense_categories?.name,
    Summa: e.amount,
    Izoh: e.description,
  }));

  return (
    <ExpenseReportBody
      data={data}
      chartData={chartData}
      exportData={exportData}
      pagination={pagination}
      fromDate={from}
      toDate={to}
      totalAmount={totalAmount}
      categories={categories}
      categoryFilter={categoryId}
    />
  );
}
