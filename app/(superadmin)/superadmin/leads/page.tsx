import { listLeadsAction } from '@/lib/actions/leads';
import { LeadsList } from '@/components/superadmin/leads-list';

export const dynamic = 'force-dynamic';

export default async function LeadsPage() {
  const leads = await listLeadsAction();
  return <LeadsList leads={leads} />;
}
