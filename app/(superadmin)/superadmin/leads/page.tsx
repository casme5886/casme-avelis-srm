import { listLeadsAction } from '@/lib/actions/leads';
import { LeadsList } from '@/components/superadmin/leads-list';
import { PLANS } from '@/lib/tenant/plans';

export const dynamic = 'force-dynamic';

export default async function LeadsPage() {
  const { leads, notes } = await listLeadsAction();
  return <LeadsList leads={leads} notes={notes} plans={PLANS.map((p) => p.name)} />;
}
