export const dynamic = 'force-dynamic';

import { HelpView } from '@/components/account/help-view';

export default function HelpPage() {
  return (
    <HelpView
      supportPhone={process.env.SUPPORT_PHONE || '+998979494499'}
      supportTelegram={process.env.SUPPORT_TELEGRAM || ''}
    />
  );
}
