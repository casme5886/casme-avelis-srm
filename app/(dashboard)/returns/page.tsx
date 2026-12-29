import { listReturnsAction } from '@/lib/actions/operations';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { ReturnsPageBody } from '@/components/operations/returns-page-body';
import { ExchangeSalesList } from '@/components/pos/exchange-sales-list';

export default async function ReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; page?: string; from?: string; to?: string; view?: string }>;
}) {
  const { reason, page, from, to, view } = await searchParams;
  // Billz uslubi: avval sotuvni tanlab qaytarish/almashtirish; qaytarilganlar tarixi — alohida
  if (view !== 'history') return <ExchangeSalesList historyHref="/returns?view=history" />;
  const { data: returns, pagination } = await listReturnsAction({
    reasonSearch: reason,
    fromDate: from,
    toDate: to,
    page: Number(page) || 1,
  });

  const coverImages = await getCoverImagesForProductsAction((returns as any[]).map((r) => r.product_id));

  return (
    <ReturnsPageBody
      returns={returns}
      pagination={pagination}
      reasonSearch={reason}
      fromDate={from}
      toDate={to}
      coverImages={coverImages}
    />
  );
}
