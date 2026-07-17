import { listDefectsAction } from '@/lib/actions/operations';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { DefectsPageBody } from '@/components/operations/defects-page-body';

export default async function DefectsPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; page?: string; from?: string; to?: string }>;
}) {
  const { reason, page, from, to } = await searchParams;
  const { data: defects, pagination } = await listDefectsAction({
    reasonSearch: reason,
    fromDate: from,
    toDate: to,
    page: Number(page) || 1,
  });

  const totalCostLoss = defects.reduce((sum: number, d: any) => sum + Number(d.cost_loss), 0);
  const coverImages = await getCoverImagesForProductsAction((defects as any[]).map((d) => d.product_id));

  return (
    <DefectsPageBody
      defects={defects}
      pagination={pagination}
      totalCostLoss={totalCostLoss}
      reasonSearch={reason}
      fromDate={from}
      toDate={to}
      coverImages={coverImages}
    />
  );
}
