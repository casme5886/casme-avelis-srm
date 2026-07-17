import { getWarehouseReportAction } from '@/lib/actions/reports';
import { WarehouseMovementsReportBody } from '@/components/reports/warehouse-movements-report-body';

export default async function WarehouseReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string; page?: string }>;
}) {
  const { from, to, type, page } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const { data, pagination } = await getWarehouseReportAction({
    fromDate: from ?? monthStart,
    toDate: to ?? today,
    movementType: type as any,
    page: Number(page) || 1,
  });

  const exportData = data.map((m: any) => ({
    Sana: m.created_at,
    Mahsulot: m.products?.name_i18n?.uz,
    Turi: m.type,
    Sabab: m.reason,
    Miqdor: m.quantity,
  }));

  return (
    <WarehouseMovementsReportBody
      data={data}
      exportData={exportData}
      pagination={pagination}
      fromDate={from}
      toDate={to}
      movementType={type}
    />
  );
}
