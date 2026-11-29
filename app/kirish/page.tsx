import type { Metadata } from 'next';
import { WorkspaceLogin } from '@/components/auth/workspace-login';
import { BASE_DOMAIN } from '@/lib/tenant/server';

export const metadata: Metadata = { title: 'Merko — kirish' };

export default function KirishPage() {
  return (
    <WorkspaceLogin
      baseDomain={BASE_DOMAIN}
      supportPhone={process.env.SUPPORT_PHONE || '+998979494499'}
      supportTelegram={process.env.SUPPORT_TELEGRAM || ''}
    />
  );
}
