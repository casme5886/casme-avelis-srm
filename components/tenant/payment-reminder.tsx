'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertTriangle, X } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';

export type SubscriptionNotice = { daysLeft: number; trial: boolean; expires: string } | null;

const Ctx = createContext<SubscriptionNotice>(null);

export function SubscriptionNoticeProvider({ value, children }: { value: SubscriptionNotice; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');

/** Bosh sahifadagi katta "To'lov eslatmasi" kartasi (Billz uslubida). */
export function PaymentReminderCard() {
  const s = useContext(Ctx);
  const { t } = useTranslation();
  if (!s) return null;
  return (
    <Link href="/settings/subscription" className="mb-4 flex items-center gap-4 rounded-[28px] bg-surface p-5 active:scale-[0.99]">
      <div className="min-w-0 flex-1">
        <p className="text-[22px] font-bold leading-tight text-ink">{t('pay_rem_title')}</p>
        <p className="mt-1.5 text-[15px] leading-snug text-ink/65">
          {t('pay_rem_body_1')} <b className="font-semibold text-amber">{ddmmyyyy(s.expires)}</b> {t('pay_rem_body_2')}
        </p>
      </div>
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-amber/[0.16] text-amber">
        <AlertTriangle size={28} strokeWidth={2.4} />
      </span>
    </Link>
  );
}

/** Pastki menyu ustidagi suzuvchi ogohlantirish — kuniga bir marta yopsa bo'ladi. */
export function PaymentReminderBanner() {
  const s = useContext(Ctx);
  const { t } = useTranslation();
  const pathname = usePathname();
  const [closed, setClosed] = useState(true);
  const key = 'merko-pay-banner-closed';
  const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);

  useEffect(() => {
    try {
      setClosed(localStorage.getItem(key) === today);
    } catch {
      setClosed(false);
    }
  }, [today]);

  if (!s || closed || pathname?.startsWith('/pos') || pathname?.startsWith('/settings/subscription')) return null;
  return (
    <div
      className="fixed inset-x-0 z-40 md:bottom-6 md:left-auto md:right-6 md:w-[420px]"
      style={{ bottom: 'calc(4.75rem + max(env(safe-area-inset-bottom), 20px))' }}
    >
      <div className="flex items-center gap-3 rounded-t-[26px] bg-[#FBEAD7] px-5 py-4 shadow-[0_-6px_20px_rgba(0,0,0,0.06)] md:rounded-[22px]">
        <AlertTriangle size={24} className="shrink-0 text-amber" />
        <Link href="/settings/subscription" className="min-w-0 flex-1 text-[16px] font-semibold leading-snug text-amber">
          {t('pay_rem_banner').replace('{d}', ddmmyyyy(s.expires))}
        </Link>
        <button
          type="button"
          aria-label={t('close')}
          onClick={() => {
            setClosed(true);
            try {
              localStorage.setItem(key, today);
            } catch {}
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-amber active:bg-amber/10"
        >
          <X size={22} />
        </button>
      </div>
    </div>
  );
}
