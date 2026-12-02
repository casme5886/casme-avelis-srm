import { redirect, notFound } from 'next/navigation';
import { getProductByIdAction } from '@/lib/actions/products';
import { listProductImagesAction } from '@/lib/actions/product-images';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createClient } from '@/lib/supabase/server';
import { ProductDetailView } from '@/components/products/product-detail-view';

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  let product: any;
  try {
    product = await getProductByIdAction(id);
  } catch {
    notFound();
  }

  const supabase = await createClient();
  const [images, stockRes, supplierRes] = await Promise.all([
    listProductImagesAction(id).catch(() => []),
    supabase
      .from('warehouse_stock')
      .select('total_quantity, reserved_quantity, warehouses(name)')
      .eq('product_id', id),
    product.primary_supplier_id
      ? supabase.from('suppliers').select('name').eq('id', product.primary_supplier_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const stock = ((stockRes.data ?? []) as any[]).map((r) => ({
    store: (Array.isArray(r.warehouses) ? r.warehouses[0]?.name : r.warehouses?.name) ?? '—',
    total: Number(r.total_quantity ?? 0),
    reserved: Number(r.reserved_quantity ?? 0),
  }));

  const canManage = user.role === 'admin' || user.role === 'menejer';

  return (
    <ProductDetailView
      product={{
        id: product.id,
        name: product.name_i18n?.uz ?? '—',
        sku: product.sku,
        barcode: product.barcode ?? null,
        unit: product.unit ?? 'dona',
        salePrice: Number(product.sale_price ?? 0),
        wholesalePrice: Number(product.wholesale_price ?? 0),
        costPrice: Number(product.cost_price ?? 0),
        freePrice: !!product.free_price,
        isWeighted: !!product.is_weighted,
        isMarked: !!product.has_serial_tracking,
        brand: product.brands?.name ?? null,
        category: product.categories?.name ?? null,
        supplier: (supplierRes.data as { name?: string } | null)?.name ?? null,
        description: product.description_i18n?.uz ?? '',
      }}
      images={images.map((img: any) => ({
        thumb: img.urls.medium || img.urls.small || img.urls.original,
        full: img.urls.large || img.urls.original,
      }))}
      stock={stock}
      canEdit={canManage}
      canReceive={user.role === 'admin' || user.role === 'omborchi'}
      showCost={user.canSeeCost}
    />
  );
}
