import { notFound } from 'next/navigation';
import { getProductByIdAction, getProductHistoryAction } from '@/lib/actions/products';
import { ProductHistoryView } from '@/components/products/product-history-view';

export default async function ProductHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let product: any;
  try {
    product = await getProductByIdAction(id);
  } catch {
    notFound();
  }
  const events = await getProductHistoryAction(id);
  return <ProductHistoryView productId={id} productName={product.name_i18n?.uz ?? ''} events={events} />;
}
