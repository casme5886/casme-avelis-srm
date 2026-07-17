import { getInventoryCountDetailAction } from '@/lib/actions/warehouse';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { InventoryCountDetailBody } from '@/components/warehouse/inventory-count-detail-body';

export default async function InventoryCountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { count, items } = await getInventoryCountDetailAction(id);
  const coverImages = await getCoverImagesForProductsAction((items as any[]).map((i) => i.product_id));

  return <InventoryCountDetailBody count={count} items={items} coverImages={coverImages} />;
}
