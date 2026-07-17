import { getSalesReportAction, getPaymentTypeBreakdownAction } from '@/lib/actions/reports';
import { listPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { SalesReportBody } from '@/components/reports/sales-report-body';

export default async function SalesReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; channel?: string; paymentType?: string; page?: string }>;
}) {
  const { from, to, channel, paymentType, page } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const fromDate = from ?? monthStart;
  const toDate = to ?? today;

  const [{ data, chart, pagination }, paymentBreakdown, paymentMethods] = await Promise.all([
    getSalesReportAction({
      fromDate,
      toDate,
      channel: (channel || undefined) as any,
      paymentType: paymentType || undefined,
      page: Number(page) || 1,
    }),
    getPaymentTypeBreakdownAction({ fromDate, toDate }),
    listPaymentMethodsAction(),
  ]);

  const paymentMethodLabels: Record<string, string> = {};
  paymentMethods.forEach((pm: any) => {
    paymentMethodLabels[pm.code] = pm.display_name;
  });

  return (
    <SalesReportBody
      data={data}
      chart={chart}
      pagination={pagination}
      fromDate={from}
      toDate={to}
      channel={channel}
      paymentType={paymentType}
      paymentBreakdown={paymentBreakdown}
      paymentMethodLabels={paymentMethodLabels}
      paymentMethods={paymentMethods}
    />
  );
}
