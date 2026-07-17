import {
  getProductByIdAction,
  listCategoriesAction,
  listBrandsAction,
} from '@/lib/actions/products';
import { listSuppliersAction } from '@/lib/actions/suppliers';
import { listProductImagesAction } from '@/lib/actions/product-images';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { ProductEditForm } from '@/components/products/product-edit-form';
import { ProductEditHeader } from '@/components/products/product-edit-header';
import { redirect } from 'next/navigation';

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [product, categories, brands, images, user, { data: suppliers }] = await Promise.all([
    getProductByIdAction(id),
    listCategoriesAction(),
    listBrandsAction(),
    listProductImagesAction(id),
    getCurrentUser(),
    listSuppliersAction({ pageSize: 100 }),
  ]);

  if (!user) redirect('/login');

  return (
    <div className="max-w-2xl space-y-6">
      <ProductEditHeader name={product.name_i18n.uz} sku={product.sku} productId={id} images={images} />

      <ProductEditForm
        product={product}
        categories={categories}
        brands={brands}
        suppliers={suppliers}
        currentUserRole={user.role}
      />
    </div>
  );
}
