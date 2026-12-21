export const dynamic = 'force-dynamic';

import { Suspense } from 'react';
import { TenantChat } from '@/components/support/tenant-chat';

export default function SupportPage() {
  return (
    <Suspense>
      <TenantChat />
    </Suspense>
  );
}
