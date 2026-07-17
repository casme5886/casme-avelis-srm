import { getWarehouseReportAction } from '@/lib/actions/reports';
import { listWarehousesAction } from '@/lib/actions/warehouse';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { WarehouseMovementsBody } from '@/components/warehouse/warehouse-movements-body';

export default async function WarehouseMovementsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string; page?: string; warehouseId?: string; q?: string }>;
}) {
  const { from, to, type, page, warehouseId, q } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const [{ data, pagination }, warehouses] = await Promise.all([
    getWarehouseReportAction({
      fromDate: from ?? monthStart,
      toDate: to ?? today,
      movementType: type as any,
      warehouseId: warehouseId || undefined,
      searchTerm: q || undefined,
      page: Number(page) || 1,
    }),
    listWarehousesAction(),
  ]);

  const coverImages = await getCoverImagesForProductsAction((data as any[]).map((m) => m.product_id));

  return (
    <WarehouseMovementsBody
      movements={data}
      pagination={pagination}
      fromDate={from}
      toDate={to}
      movementType={type}
      warehouseId={warehouseId}
      searchTerm={q}
      warehouses={warehouses}
      coverImages={coverImages}
    />
  );
}
