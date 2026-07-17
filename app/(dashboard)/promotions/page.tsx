import { listPromotionsAction, getPromotionUsageCountsAction } from '@/lib/actions/commerce';
import { PromotionsPageBody } from '@/components/commerce/promotions-page-body';

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q, page } = await searchParams;
  const [{ data: promotions, pagination }, { data: allForKpi }] = await Promise.all([
    listPromotionsAction({ searchTerm: q, page: Number(page) || 1 }),
    listPromotionsAction({ pageSize: 100 }),
  ]);

  const activeCount = allForKpi.filter((p: any) => p.is_active).length;
  const usageMap = await getPromotionUsageCountsAction(promotions.map((p: any) => p.id));

  return (
    <PromotionsPageBody
      promotions={promotions}
      pagination={pagination}
      activeCount={activeCount}
      totalCount={allForKpi.length}
      searchTerm={q}
      usageMap={usageMap}
    />
  );
}
