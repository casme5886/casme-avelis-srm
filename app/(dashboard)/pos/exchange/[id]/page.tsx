import { notFound } from 'next/navigation';
import { getSaleForExchangeAction } from '@/lib/actions/exchange';
import { getAllCoverImagesAction } from '@/lib/actions/product-images';
import { ExchangePickItems } from '@/components/pos/exchange-pick-items';

export default async function PosExchangeSalePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [sale, covers] = await Promise.all([
    getSaleForExchangeAction(id),
    getAllCoverImagesAction().catch(() => ({}) as Record<string, { url: string; altText: string | null }>),
  ]);
  if (!sale) notFound();
  const images: Record<string, string> = {};
  for (const it of sale.items) {
    const url = covers[it.productId]?.url ?? (it.parentId ? covers[it.parentId]?.url : undefined);
    if (url) images[it.productId] = url;
  }
  return <ExchangePickItems sale={sale} images={images} />;
}
