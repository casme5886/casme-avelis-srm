import {
  listProductsAction,
  listCategoriesAction,
  listBrandsAction,
  getArchivedProductsCountAction,
} from '@/lib/actions/products';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { getLowStockAction, getExpiringBatchesAction, getWarehouseStockAction, listWarehousesAction } from '@/lib/actions/warehouse';
import { listSuppliersAction } from '@/lib/actions/suppliers';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { ProductsHeader } from '@/components/products/products-header';
import { ProductExplorer } from '@/components/products/product-explorer';

export default async function ProductsPage() {
  const [products, categories, brands, archivedCount, lowStock, expiring, user, warehouseStock, warehouses, suppliers] =
    await Promise.all([
      listProductsAction(),
      listCategoriesAction(),
      listBrandsAction(),
      getArchivedProductsCountAction().catch(() => 0),
      getLowStockAction().catch(() => []),
      getExpiringBatchesAction().catch(() => []),
      getCurrentUser(),
      getWarehouseStockAction().catch(() => []),
      listWarehousesAction().catch(() => []),
      listSuppliersAction({ pageSize: 100 })
        .then((r) => r.data as { id: string; name: string }[])
        .catch(() => []),
    ]);

  const coverImages = await getCoverImagesForProductsAction(products.map((p: any) => p.id));
  const canManage = user?.role === 'admin' || user?.role === 'menejer';

  // ✅ YANGI: har bir mahsulot uchun jami ombor qoldig'i (barcha
  // omborlar bo'yicha yig'ilgan) — ro'yxatda ko'rsatish uchun.
  const stockByProduct: Record<string, number> = {};
  const productsByWarehouse: Record<string, string[]> = {};
  (warehouseStock as any[]).forEach((row) => {
    stockByProduct[row.product_id] = (stockByProduct[row.product_id] ?? 0) + Number(row.total_quantity);
    if (Number(row.total_quantity) > 0) {
      (productsByWarehouse[row.warehouse_id] ??= []).push(row.product_id);
    }
  });

  // ✅ YANGI: kam qoldiqli mahsulotlar ID'lari — ro'yxatda belgi
  // ko'rsatish uchun (mavjud `lowStock` ma'lumotidan, qo'shimcha
  // so'rovsiz).
  const lowStockProductIds = Array.from(new Set((lowStock as any[]).map((row) => row.product_id)));

  return (
    <div className="space-y-6 animate-fade-in">
      <ProductsHeader
        totalCount={products.length}
        lowStockCount={lowStock.length}
        expiringCount={expiring.length}
        archivedCount={archivedCount}
      />

      <ProductExplorer
        products={products as any}
        categories={categories}
        brands={brands}
        coverImages={coverImages}
        canManage={canManage}
        stockByProduct={stockByProduct}
        lowStockProductIds={lowStockProductIds}
        warehouses={(warehouses ?? []) as { id: string; name: string }[]}
        suppliers={suppliers}
        productsByWarehouse={productsByWarehouse}
      />
    </div>
  );
}
