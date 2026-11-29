'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useRouter } from 'next/navigation';
import { Lock, CalendarX, Store, Phone, Send } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { MerkoLogo } from '@/components/brand/merko-logo';
import type { TranslationKey } from '@/lib/i18n/translations';

const TEXT = {
  blocked: { icon: Lock, title: 'ab_blocked_t', body: 'ab_blocked_b' },
  expired: { icon: CalendarX, title: 'ab_expired_t', body: 'ab_expired_b' },
  wrong_tenant: { icon: Store, title: 'ab_wrong_t', body: 'ab_wrong_b' },
  no_tenant: { icon: Store, title: 'ab_none_t', body: 'ab_none_b' },
} as const satisfies Record<string, { icon: unknown; title: TranslationKey; body: TranslationKey }>;

export function AccessBlocked({
  reason,
  tenantName,
  supportPhone,
  supportTelegram,
}: {
  reason: keyof typeof TEXT;
  tenantName?: string | null;
  supportPhone: string;
  supportTelegram: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const c = TEXT[reason];
  const Icon = c.icon;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-porcelain px-5 py-10">
      <MerkoLogo height={40} />
      <div className="mt-8 w-full max-w-md rounded-[28px] bg-surface p-7 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose/[0.12] text-rose">
          <Icon size={30} />
        </span>
        {tenantName && <p className="mt-4 text-[15px] font-medium text-warm-gray">{tenantName}</p>}
        <h1 className="mt-1 text-[24px] font-bold tracking-tight text-ink">{t(c.title)}</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-ink/65">{t(c.body)}</p>
        <div className="mt-6 grid gap-2.5">
          <a href={`tel:${supportPhone.replace(/\s/g, '')}`} className="flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white">
            <Phone size={19} /> {supportPhone}
          </a>
          {supportTelegram && (
            <a
              href={`https://t.me/${supportTelegram.replace(/^@/, '')}`}
              target="_blank"
              rel="noreferrer"
              className="flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-ink/[0.06] text-[17px] font-semibold text-ink/80"
            >
              <Send size={19} /> Telegram
            </a>
          )}
          <button
            type="button"
            onClick={async () => {
              await createClient().auth.signOut();
              router.replace('/login');
              router.refresh();
            }}
            className="h-[52px] rounded-2xl text-[16px] font-medium text-ink/60"
          >
            {t('logout_short')}
          </button>
        </div>
      </div>
    </div>
  );
}
