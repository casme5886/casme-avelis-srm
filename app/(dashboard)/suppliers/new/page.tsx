import { Card, CardContent } from '@/components/ui/card';
import { SupplierForm } from '@/components/suppliers/supplier-form';
import { NewSupplierHeader } from '@/components/suppliers/new-supplier-header';

export default function NewSupplierPage() {
  return (
    <div className="max-w-lg space-y-6">
      <NewSupplierHeader />
      <Card>
        <CardContent className="pt-6">
          <SupplierForm />
        </CardContent>
      </Card>
    </div>
  );
}
