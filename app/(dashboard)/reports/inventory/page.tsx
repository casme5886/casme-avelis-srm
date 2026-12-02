import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getInventoryReportAction } from '@/lib/actions/reports';
import { listCategoriesAction, listBrandsAction } from '@/lib/actions/products';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { InventoryReportBody } from '@/components/reports/inventory-report-body';

export default async function InventoryReportPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    lowStockOnly?: string;
    categoryId?: string;
    brandId?: string;
    sortBy?: string;
    sortDir?: string;
  }>;
}) {
  const { page, lowStockOnly, categoryId, brandId, sortBy, sortDir } = await searchParams;

  const user = await getCurrentUser();
  const [{ data, totalValuation, pagination }, categories, brands] = await Promise.all([
    getInventoryReportAction({
      page: Number(page) || 1,
      lowStockOnly: lowStockOnly === '1',
      categoryId: categoryId || undefined,
      brandId: brandId || undefined,
      sortBy: sortBy as any,
      sortDir: sortDir as any,
    }),
    listCategoriesAction(),
    listBrandsAction(),
  ]);

  const coverImages = await getCoverImagesForProductsAction((data as any[]).map((r) => r.product_id));

  const exportData = data.map((row: any) => ({
    SKU: row.products?.sku,
    Nomi: row.products?.name_i18n?.uz,
    Kategoriya: row.products?.categories?.name ?? '',
    Brend: row.products?.brands?.name ?? '',
    Jami: row.total_quantity,
    Mavjud: row.available_quantity,
    'Min. qoldiq': row.min_quantity,
    Qiymat: user?.canSeeCost ? Number(row.total_quantity) * Number(row.products?.cost_price ?? 0) : '',
  }));

  return (
    <InventoryReportBody
      data={data}
      exportData={exportData}
      totalValuation={totalValuation}
      pagination={pagination}
      lowStockOnly={lowStockOnly === '1'}
      categories={categories}
      brands={brands}
      categoryFilter={categoryId}
      brandFilter={brandId}
      sortBy={sortBy}
      sortDir={sortDir}
      coverImages={coverImages}
    />
  );
}
