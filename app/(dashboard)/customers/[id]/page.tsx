import {
  getCustomerByIdAction,
  listLoyaltyTiersAction,
  getCustomerDebtHistoryAction,
  getCustomerBonusHistoryAction,
  getCustomerOrdersAction,
} from '@/lib/actions/customers';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listEnabledPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { CustomerDetailBody } from '@/components/customers/customer-detail-body';
import { redirect } from 'next/navigation';

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const [customer, tiers, debtHistory, bonusHistory, paymentMethods, orders] = await Promise.all([
    getCustomerByIdAction(id),
    listLoyaltyTiersAction(),
    getCustomerDebtHistoryAction(id),
    getCustomerBonusHistoryAction(id).catch(() => []),
    listEnabledPaymentMethodsAction(),
    getCustomerOrdersAction(id).catch(() => []),
  ]);

  return (
    <CustomerDetailBody
      customer={customer}
      tiers={tiers}
      debtHistory={debtHistory}
      bonusHistory={bonusHistory}
      userRole={user.role}
      paymentMethods={paymentMethods}
      orders={orders as any[]}
    />
  );
}
