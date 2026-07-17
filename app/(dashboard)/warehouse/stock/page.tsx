import { getWarehouseStockAction } from '@/lib/actions/warehouse';
import { getInventoryReportAction } from '@/lib/actions/reports';
import { listCategoriesAction, listBrandsAction } from '@/lib/actions/products';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { WarehouseStockHeader } from '@/components/warehouse/warehouse-stock-header';
import { WarehouseStockTable } from '@/components/warehouse/warehouse-stock-table';
import { Card } from '@/components/ui/card';

export default async function WarehouseStockPage() {
  const stock = await getWarehouseStockAction();

  // getInventoryReportAction admin/menejer/omborchi bilan cheklangan —
  // boshqa rollar (kassir/operator) sahifani ko'ra oladi, lekin
  // qiymat-KPI'siz (graceful degradation, backend'ga tegilmadi).
  const [valuationReport, categories, brands] = await Promise.all([
    getInventoryReportAction({ pageSize: 1 }).catch(() => null),
    listCategoriesAction().catch(() => []),
    listBrandsAction().catch(() => []),
  ]);

  const coverImages = await getCoverImagesForProductsAction(
    (stock as any[]).map((r) => r.product_id)
  );

  const lowStockCount = stock.filter((r: any) => r.total_quantity <= r.min_quantity).length;

  return (
    <div className="space-y-6 animate-fade-in">
      <WarehouseStockHeader
        totalRows={stock.length}
        lowStockCount={lowStockCount}
        valuation={valuationReport?.totalValuation ?? null}
      />

      <Card className="overflow-hidden p-4">
        <WarehouseStockTable
          stock={stock as any}
          coverImages={coverImages}
          categories={categories}
          brands={brands}
        />
      </Card>
    </div>
  );
}
