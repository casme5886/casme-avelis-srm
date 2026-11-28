import { LearnPageView } from '@/components/learn/learn-page-view';
import { listLearnVideosAction } from '@/lib/actions/superadmin';

export const dynamic = 'force-dynamic';

export default async function LearnPage() {
  const rows = await listLearnVideosAction().catch(() => []);
  return <LearnPageView videos={rows.map((v) => ({ title: v.title, youtubeId: v.youtube_id }))} />;
}
