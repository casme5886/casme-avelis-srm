import { NewTenantForm, type NewTenantPrefill } from '@/components/superadmin/new-tenant-form';
import { BASE_DOMAIN } from '@/lib/tenant/server';
import { getLeadAction } from '@/lib/actions/leads';

export const dynamic = 'force-dynamic';

export default async function NewTenantPage({ searchParams }: { searchParams: { lead?: string } }) {
  let prefill: NewTenantPrefill = {};
  if (searchParams.lead) {
    const l = await getLeadAction(searchParams.lead);
    if (l) prefill = { leadId: l.id, business: l.business ?? '', name: l.name, phone: l.phone, plan: l.plan ?? undefined };
  }
  return <NewTenantForm baseDomain={BASE_DOMAIN} prefill={prefill} />;
}
