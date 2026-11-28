import { listLearnVideosAction } from '@/lib/actions/superadmin';
import { VideosManager } from '@/components/superadmin/videos-manager';

export const dynamic = 'force-dynamic';

export default async function VideosPage() {
  const videos = await listLearnVideosAction();
  return <VideosManager videos={videos} />;
}
