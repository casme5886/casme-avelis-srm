import { ReturnCreateForm } from '@/components/operations/return-create-form';
import { NewReturnHeader } from '@/components/operations/new-return-header';

export default async function NewReturnPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  return (
    <div className="max-w-xl space-y-6">
      <NewReturnHeader />
      <ReturnCreateForm initialOrderNumber={order} />
    </div>
  );
}
