export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';
import { AiChat } from '@/components/support/ai-chat';
import { aiConfigured } from '@/lib/ai/client';

export default function AiHelpPage() {
  if (!aiConfigured()) redirect('/help/support');
  return <AiChat />;
}
