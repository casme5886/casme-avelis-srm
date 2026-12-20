import { listAllTicketsAction, listAppErrorsAction, listSuperAuditAction } from '@/lib/actions/support';
import { SuperSupport } from '@/components/superadmin/super-support';
import { AgentLinkCard } from '@/components/superadmin/agent-link-card';
import { listChatThreadsAction } from '@/lib/actions/support-chat';

export const dynamic = 'force-dynamic';

export default async function SupportPage(props: { searchParams: Promise<{ tab?: string; chat?: string }> }) {
  const searchParams = await props.searchParams;
  const [tickets, chats, errors, audit] = await Promise.all([
    listAllTicketsAction().catch(() => []),
    listChatThreadsAction().catch(() => []),
    listAppErrorsAction().catch(() => []),
    listSuperAuditAction().catch(() => []),
  ]);
  return (
    <>
      <AgentLinkCard />
      <SuperSupport tickets={tickets} chats={chats} errors={errors} audit={audit} initialTab={(searchParams.tab as any) ?? 'tickets'} initialChat={searchParams.chat ?? null} />
    </>
  );
}
