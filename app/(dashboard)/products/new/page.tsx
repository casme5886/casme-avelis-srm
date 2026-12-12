import { listCategoriesAction, listBrandsAction } from '@/lib/actions/products';
import { listSuppliersAction } from '@/lib/actions/suppliers';
import { listWarehousesAction } from '@/lib/actions/warehouse';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { ProductCreateForm } from '@/components/products/product-create-form';

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const [categories, brands, { data: suppliers }, warehouses, user] = await Promise.all([
    listCategoriesAction(),
    listBrandsAction(),
    listSuppliersAction({ pageSize: 100 }),
    listWarehousesAction(),
    getCurrentUser(),
  ]);

  // ✅ Boshlang'ich miqdor kiritish — ombor kirimi (`receiveStockBatchAction`)
  // faqat admin/omborchi uchun ruxsat etilgan (DB darajasida ham), mahsulot
  // yaratish esa admin/menejer uchun — shu ikkisining kesishmasi FAQAT admin.
  // Shuning uchun bu maydon faqat admin uchun ko'rsatiladi (lib/actions/warehouse.ts
  // dagi RISK MATRIX izohiga qarang — menejer uchun yashirin xato bermaslik uchun).
  const canAddInitialStock = user?.role === 'admin';

  return (
    <ProductCreateForm
        initialVariants={type === 'variant'}
        categories={categories}
        brands={brands}
        suppliers={suppliers}
        warehouses={warehouses}
        canAddInitialStock={canAddInitialStock}
        canManageTax={user?.role === 'admin' || user?.role === 'menejer'}
      />
  );
}
