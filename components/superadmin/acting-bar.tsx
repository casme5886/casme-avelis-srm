'use client';

import { useTransition } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { exitTenantToAdminAction } from '@/lib/actions/superadmin';

/** Bosh admin biror biznes SRM'ida ishlayotganda tepada ko'rinadi. */
export function SuperadminActingBar({ tenantName }: { tenantName: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-ink px-4 py-2 text-[14px] text-white">
      <ShieldCheck size={16} className="shrink-0 text-[#8C8BFF]" />
      <span className="truncate">
        Siz <b>{tenantName}</b> SRM&apos;ida bosh admin sifatida ishlayapsiz
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await exitTenantToAdminAction();
            window.location.href = '/superadmin';
          })
        }
        className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-semibold hover:bg-white/25 disabled:opacity-50"
      >
        <ArrowLeft size={14} /> Admin panel
      </button>
    </div>
  );
}
