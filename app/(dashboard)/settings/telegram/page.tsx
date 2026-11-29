import { getMyTelegramStatusAction } from '@/lib/actions/telegram-link';
import { TelegramLinkView } from '@/components/settings/telegram-link-view';

export const dynamic = 'force-dynamic';

export default async function TelegramSettingsPage() {
  const status = await getMyTelegramStatusAction();
  return <TelegramLinkView status={status} />;
}
