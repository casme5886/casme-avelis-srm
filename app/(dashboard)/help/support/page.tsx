export const dynamic = 'force-dynamic';

import { listMyTicketsAction } from '@/lib/actions/support';
import { SupportView } from '@/components/support/support-view';

export default async function SupportPage() {
  const tickets = await listMyTicketsAction().catch(() => []);
  return <SupportView tickets={tickets} />;
}
