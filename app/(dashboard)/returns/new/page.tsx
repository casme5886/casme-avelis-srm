import { ReturnCreateForm } from '@/components/operations/return-create-form';
import { NewReturnHeader } from '@/components/operations/new-return-header';

export default function NewReturnPage() {
  return (
    <div className="max-w-xl space-y-6">
      <NewReturnHeader />
      <ReturnCreateForm />
    </div>
  );
}
