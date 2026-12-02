import { listWarehousesAction } from '@/lib/actions/warehouse';
import { listSuppliersAction } from '@/lib/actions/suppliers';
import { listProductsAction, listBrandsAction, listCategoriesAction } from '@/lib/actions/products';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { ReceiveStockForm } from '@/components/warehouse/receive-stock-form';
import { ReceiveStockHeader } from '@/components/warehouse/receive-stock-header';

export default async function ReceiveStockPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product: preselectId } = await searchParams;
  const [warehouses, { data: suppliers }, products, brands, categories] = await Promise.all([
    listWarehousesAction(),
    listSuppliersAction({ pageSize: 100 }),
    listProductsAction(),
    listBrandsAction(),
    listCategoriesAction(),
  ]);

  const coverImages = await getCoverImagesForProductsAction(products.map((p: any) => p.id));

  return (
    <div className="max-w-5xl space-y-6">
      <ReceiveStockHeader />
      <ReceiveStockForm
        products={products as any}
        brands={brands}
        categories={categories}
        coverImages={coverImages}
        warehouses={warehouses}
        suppliers={suppliers}
        preselectProductId={preselectId}
      />
    </div>
  );
}
