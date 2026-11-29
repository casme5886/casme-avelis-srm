import { FiscalView } from '@/components/settings/fiscal-view';

export default function FiscalPage() {
  return <FiscalView supportPhone={process.env.SUPPORT_PHONE || '+998979494499'} supportTelegram={process.env.SUPPORT_TELEGRAM || ''} />;
}
