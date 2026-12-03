import { listAllTicketsAction, listAppErrorsAction, listSuperAuditAction } from '@/lib/actions/support';
import { SuperSupport } from '@/components/superadmin/super-support';

export const dynamic = 'force-dynamic';

export default async function SupportPage({ searchParams }: { searchParams: { tab?: string } }) {
  const [tickets, errors, audit] = await Promise.all([
    listAllTicketsAction().catch(() => []),
    listAppErrorsAction().catch(() => []),
    listSuperAuditAction().catch(() => []),
  ]);
  return <SuperSupport tickets={tickets} errors={errors} audit={audit} initialTab={(searchParams.tab as any) ?? 'tickets'} />;
}
