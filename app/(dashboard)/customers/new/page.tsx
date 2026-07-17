import { Card, CardContent } from '@/components/ui/card';
import { CustomerForm } from '@/components/customers/customer-form';
import { NewCustomerHeader } from '@/components/customers/new-customer-header';

export default function NewCustomerPage() {
  return (
    <div className="max-w-lg space-y-6">
      <NewCustomerHeader />
      <Card>
        <CardContent className="pt-6">
          <CustomerForm tiers={[]} />
        </CardContent>
      </Card>
    </div>
  );
}
