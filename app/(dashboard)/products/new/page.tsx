import { listCategoriesAction, listBrandsAction } from '@/lib/actions/products';
import { listSuppliersAction } from '@/lib/actions/suppliers';
import { ProductCreateForm } from '@/components/products/product-create-form';
import { NewProductHeader } from '@/components/products/new-product-header';

export default async function NewProductPage() {
  const [categories, brands, { data: suppliers }] = await Promise.all([
    listCategoriesAction(),
    listBrandsAction(),
    listSuppliersAction({ pageSize: 100 }),
  ]);

  return (
    <div className="max-w-2xl space-y-6">
      <NewProductHeader />
      <ProductCreateForm categories={categories} brands={brands} suppliers={suppliers} />
    </div>
  );
}
