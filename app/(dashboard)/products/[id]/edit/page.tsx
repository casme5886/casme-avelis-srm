import {
  getProductByIdAction,
  listCategoriesAction,
  listBrandsAction,
} from '@/lib/actions/products';
import { listSuppliersAction } from '@/lib/actions/suppliers';
import { listProductImagesAction } from '@/lib/actions/product-images';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { ProductEditForm } from '@/components/products/product-edit-form';
import { VariantsPanel } from '@/components/products/variants-panel';
import { listVariantsAction } from '@/lib/actions/products';
import Link from 'next/link';
import { T } from '@/components/i18n/t-text';
import { ProductEditHeader } from '@/components/products/product-edit-header';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { listWarehousesAction } from '@/lib/actions/warehouse';
import { originalFeatureEnabled } from '@/lib/actions/features';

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

  const p = product as any;
  const canReceive = user.role === 'admin' || user.role === 'omborchi';
  const supabase = await createClient();
  const [stockRes, warehouses, originalEnabled] = await Promise.all([
    supabase.from('warehouse_stock').select('total_quantity, min_quantity, warehouses(name)').eq('product_id', id),
    canReceive ? listWarehousesAction().catch(() => []) : Promise.resolve([]),
    originalFeatureEnabled(),
  ]);
  const stockRows = (stockRes.data ?? []) as any[];
  const stock = stockRows.map((r) => ({
    store: (Array.isArray(r.warehouses) ? r.warehouses[0]?.name : r.warehouses?.name) ?? '—',
    total: Number(r.total_quantity ?? 0),
  }));
  const minQ = stockRows.map((r) => r.min_quantity).find((v) => v != null);
  const variants = p.is_variant_parent ? await listVariantsAction(id) : [];
  const canManage = user.role === 'admin' || user.role === 'menejer';

  return (
    <div className="max-w-2xl space-y-6">
      <ProductEditHeader name={product.name_i18n.uz} sku={product.sku} />

      {p.parent_id && (
        <Link href={`/products/${p.parent_id}/edit`} className="inline-flex items-center gap-1.5 rounded-full bg-rose/[0.08] px-3 py-1.5 text-[13px] font-medium text-rose">
          ← <T k="parent_product" /> · {Object.values(p.variant_attributes ?? {}).join(' / ')}
        </Link>
      )}

      {p.is_variant_parent && (
        <VariantsPanel
          parentId={id}
          options={(p.variant_options ?? []) as { name: string; values: string[] }[]}
          variants={variants}
          basePrice={Number(p.sale_price)}
          canManage={canManage}
        />
      )}

      <ProductEditForm
        product={product}
        categories={withCurrent(categories, p.categories)}
        brands={withCurrent(brands, p.brands)}
        suppliers={suppliers}
        currentUserRole={user.role}
        images={images}
        stock={stock}
        minQuantity={minQ != null ? Number(minQ) : null}
        warehouses={(warehouses as any[]).map((w) => ({ id: w.id, name: w.name }))}
        canReceive={canReceive}
        originalEnabled={originalEnabled}
        variants={variants.filter((v) => v.isActive).map((v) => ({ id: v.id, label: Object.values(v.attributes).join(' / ') || v.sku, sku: v.sku, stock: v.stock }))}
      />
    </div>
  );
}

/** Arxivlangan brend/turkum shu mahsulotda tanlangan bo'lsa — ro'yxatda ko'rinib tursin (saqlaganda o'chib ketmasin) */
function withCurrent(list: { id: string; name: string }[], cur: { id?: string; name?: string } | null | undefined) {
  if (!cur?.id || list.some((x) => x.id === cur.id)) return list;
  return [...list, { id: cur.id, name: `${cur.name ?? '—'} (arxiv)` }];
}
