import { listAllTicketsAction, listAppErrorsAction, listSuperAuditAction } from '@/lib/actions/support';
import { SuperSupport } from '@/components/superadmin/super-support';

export const dynamic = 'force-dynamic';

export default async function SupportPage(props: { searchParams: Promise<{ tab?: string }> }) {
  const searchParams = await props.searchParams;
  const [tickets, errors, audit] = await Promise.all([
    listAllTicketsAction().catch(() => []),
    listAppErrorsAction().catch(() => []),
    listSuperAuditAction().catch(() => []),
  ]);
  return <SuperSupport tickets={tickets} errors={errors} audit={audit} initialTab={(searchParams.tab as any) ?? 'tickets'} />;
}
