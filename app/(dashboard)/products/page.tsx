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

export const dynamic = 'force-dynamic';

export default async function ProductsPage() {
  try {
    return await renderProductsPage();
  } catch (e) {
    // Next'ning ichki signallari (yo'naltirish, dinamik sahifa) — o'tkazib yuboriladi.
    const digest = String((e as { digest?: unknown } | null)?.digest ?? '');
    if (/^(DYNAMIC_SERVER_USAGE|NEXT_REDIRECT|NEXT_NOT_FOUND)/.test(digest)) throw e;
    // Server xatosi production'da yashiriladi — sababini ko'rsatib qo'yamiz (diagnostika).
    const m = e instanceof Error ? e.message : String(e);
    console.error('[products page]', e);
    return (
      <div className="mx-auto mt-10 max-w-xl rounded-2xl border border-danger/20 bg-danger/[0.05] p-5 text-[14px] text-danger">
        <p className="font-semibold">Mahsulotlar sahifasi ochilmadi</p>
        <p className="mt-2 break-words font-data text-[13px]">{m}</p>
      </div>
    );
  }
}

async function renderProductsPage() {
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
  // Variantlar: ro'yxatda asosiy mahsulot ostida jamlanadi (qoldig'i yig'iladi).
  const variantCounts: Record<string, number> = {};
  (products as any[]).forEach((p) => {
    if (p.parent_id) {
      variantCounts[p.parent_id] = (variantCounts[p.parent_id] ?? 0) + 1;
      stockByProduct[p.parent_id] = (stockByProduct[p.parent_id] ?? 0) + (stockByProduct[p.id] ?? 0);
    }
  });
  const variantSearch: Record<string, string> = {};
  (products as any[]).forEach((p) => {
    if (p.parent_id) variantSearch[p.parent_id] = `${variantSearch[p.parent_id] ?? ''} ${p.sku} ${p.barcode ?? ''}`.toLowerCase();
  });
  const listProducts = (products as any[]).filter((p) => !p.parent_id).map((p) => (variantSearch[p.id] ? { ...p, variantSearch: variantSearch[p.id] } : p));

  const lowStockProductIds = Array.from(new Set((lowStock as any[]).map((row) => row.product_id)));

  return (
    <div className="space-y-6 animate-fade-in">
      <ProductsHeader
        totalCount={listProducts.length}
        lowStockCount={lowStock.length}
        expiringCount={expiring.length}
        archivedCount={archivedCount}
      />

      <ProductExplorer
        products={listProducts as any}
        variantCounts={variantCounts}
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
