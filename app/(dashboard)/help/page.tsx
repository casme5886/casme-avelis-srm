export const dynamic = 'force-dynamic';

import { HelpView } from '@/components/account/help-view';
import { listLearnVideosAction } from '@/lib/actions/superadmin';
import { aiConfigured } from '@/lib/ai/client';

export default async function HelpPage() {
  const rows = await listLearnVideosAction().catch(() => []);
  return (
    <HelpView
      supportPhone={process.env.SUPPORT_PHONE || '+998979494499'}
      supportTelegram={process.env.SUPPORT_TELEGRAM || ''}
      aiEnabled={aiConfigured()}
      videos={rows.map((v) => ({ title: v.title, youtubeId: v.youtube_id }))}
    />
  );
}
