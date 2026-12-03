import { getBillingAction, listPromoCodesAction } from '@/lib/actions/superadmin';
import { BillingView } from '@/components/superadmin/billing-view';

export const dynamic = 'force-dynamic';

export default async function BillingPage() {
  const [rows, promos] = await Promise.all([getBillingAction(), listPromoCodesAction()]);
  return <BillingView rows={rows} promos={promos} />;
}
