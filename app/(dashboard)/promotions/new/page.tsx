import { Card, CardContent } from '@/components/ui/card';
import { PromotionCreateForm } from '@/components/commerce/promotion-create-form';
import { NewPromoHeader } from '@/components/commerce/new-promo-header';

export default function NewPromotionPage() {
  return (
    <div className="max-w-xl space-y-6">
      <NewPromoHeader />
      <Card>
        <CardContent className="pt-6">
          <PromotionCreateForm />
        </CardContent>
      </Card>
    </div>
  );
}
