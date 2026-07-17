import { Card, CardContent } from '@/components/ui/card';
import { IssueGiftCardForm } from '@/components/commerce/issue-gift-card-form';
import { NewGiftCardHeader } from '@/components/commerce/new-gift-card-header';

export default function NewGiftCardPage() {
  return (
    <div className="max-w-lg space-y-6">
      <NewGiftCardHeader />
      <Card>
        <CardContent className="pt-6">
          <IssueGiftCardForm />
        </CardContent>
      </Card>
    </div>
  );
}
