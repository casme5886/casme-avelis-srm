import { listAnnouncementsAction } from '@/lib/actions/superadmin';
import { AnnouncementsManager } from '@/components/superadmin/announcements-manager';

export const dynamic = 'force-dynamic';

export default async function AnnouncementsPage() {
  const items = await listAnnouncementsAction();
  return <AnnouncementsManager items={items} />;
}
