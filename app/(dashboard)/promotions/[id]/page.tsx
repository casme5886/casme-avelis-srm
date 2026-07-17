import { getPromotionByIdAction } from '@/lib/actions/commerce';
import { PromotionDetailBody } from '@/components/commerce/promotion-detail-body';

export default async function PromotionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const promo = await getPromotionByIdAction(id);

  return <PromotionDetailBody promo={promo} />;
}
