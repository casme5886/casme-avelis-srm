import { listGiftCardsAction } from '@/lib/actions/commerce';
import { GiftCardsPageBody } from '@/components/commerce/gift-cards-page-body';

export default async function GiftCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string; sortBy?: string; sortDir?: string }>;
}) {
  const { q, status, page, sortBy, sortDir } = await searchParams;
  const [{ data: giftCards, pagination }, { data: allForKpi }] = await Promise.all([
    listGiftCardsAction({
      searchTerm: q,
      status: (status || undefined) as any,
      page: Number(page) || 1,
      sortBy: sortBy as any,
      sortDir: sortDir as any,
    }),
    listGiftCardsAction({ pageSize: 100 }),
  ]);

  const activeCards = allForKpi.filter((c: any) => c.status === 'active');
  const activeBalance = activeCards.reduce((s: number, c: any) => s + Number(c.remaining_balance), 0);

  return (
    <GiftCardsPageBody
      giftCards={giftCards}
      pagination={pagination}
      activeCount={activeCards.length}
      activeBalance={activeBalance}
      searchTerm={q}
      statusFilter={status}
      sortBy={sortBy}
      sortDir={sortDir}
    />
  );
}
