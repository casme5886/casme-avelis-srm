import { ReturnCreateForm } from '@/components/operations/return-create-form';
import { listEnabledPaymentMethodsAction } from '@/lib/actions/payment-methods';

export default async function NewReturnPage({ searchParams }: { searchParams: Promise<{ order?: string; mode?: string }> }) {
  const { order, mode } = await searchParams;
  const paymentMethods = await listEnabledPaymentMethodsAction().catch(() => []);
  return <ReturnCreateForm initialOrderNumber={order} mode={mode === 'exchange' ? 'exchange' : 'return'} paymentMethods={paymentMethods as { code: string; display_name: string }[]} />;
}
