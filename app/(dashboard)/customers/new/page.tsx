import { Card, CardContent } from '@/components/ui/card';
import { CustomerForm } from '@/components/customers/customer-form';
import { NewCustomerHeader } from '@/components/customers/new-customer-header';
import { NewCustomerMobile } from '@/components/customers/new-customer-mobile';

export default function NewCustomerPage() {
  return (
    <>
      {/* Telefon: Billz'dagi kabi to'liq ekranli forma (ism/familiya, bir nechta raqam, tug'ilgan kun, jins) */}
      <div className="sm:hidden" data-own-header>
        <NewCustomerMobile />
      </div>
      {/* Kompyuter: oddiy forma */}
      <div className="hidden max-w-lg space-y-6 sm:block">
        <NewCustomerHeader />
        <Card>
          <CardContent className="pt-6">
            <CustomerForm tiers={[]} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
