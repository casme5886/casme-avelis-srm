import { getCustomerDebtReportAction, getOldestDebtDatesAction } from '@/lib/actions/reports';
import { listPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { CustomerDebtReportBody } from '@/components/reports/customer-debt-report-body';

export default async function CustomerDebtReportPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sortDir?: string }>;
}) {
  const { page, sortDir } = await searchParams;
  const [{ data, totalDebt, pagination }, paymentMethods] = await Promise.all([
    getCustomerDebtReportAction({
      page: Number(page) || 1,
      sortDir: sortDir as any,
    }),
    listPaymentMethodsAction(),
  ]);

  const oldestDebtDates = await getOldestDebtDatesAction((data as any[]).map((c) => c.id));

  const exportData = data.map((c: any) => ({
    Ism: c.full_name,
    Telefon: c.phone,
    'Qarz boshlanishi': oldestDebtDates[c.id] ?? '',
    Qarz: c.total_debt,
  }));

  return (
    <CustomerDebtReportBody
      data={data}
      exportData={exportData}
      totalDebt={totalDebt}
      pagination={pagination}
      sortDir={sortDir}
      oldestDebtDates={oldestDebtDates}
      paymentMethods={paymentMethods}
    />
  );
}
