import { getExpiringBatchesAction } from '@/lib/actions/warehouse';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { ExpiringProductsBody } from '@/components/products/expiring-products-body';

export default async function ExpiringProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { days } = await searchParams;
  const threshold = Number(days) || 30;

  const batches = await getExpiringBatchesAction(threshold);
  const coverImages = await getCoverImagesForProductsAction((batches as any[]).map((b) => b.product_id));

  return <ExpiringProductsBody batches={batches} threshold={threshold} coverImages={coverImages} />;
}
