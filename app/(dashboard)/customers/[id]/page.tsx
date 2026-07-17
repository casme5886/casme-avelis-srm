import {
  getCustomerByIdAction,
  listLoyaltyTiersAction,
  getCustomerDebtHistoryAction,
  getCustomerBonusHistoryAction,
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

  const [customer, tiers, debtHistory, bonusHistory, user, paymentMethods] = await Promise.all([
    getCustomerByIdAction(id),
    listLoyaltyTiersAction(),
    getCustomerDebtHistoryAction(id),
    getCustomerBonusHistoryAction(id).catch(() => []),
    getCurrentUser(),
    listEnabledPaymentMethodsAction(),
  ]);

  if (!user) redirect('/login');

  return (
    <CustomerDetailBody
      customer={customer}
      tiers={tiers}
      debtHistory={debtHistory}
      bonusHistory={bonusHistory}
      userRole={user.role}
      paymentMethods={paymentMethods}
    />
  );
}
