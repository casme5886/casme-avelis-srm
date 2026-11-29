'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Send, CheckCircle2, BellRing, BarChart3, PackageX, Wallet, RefreshCw } from 'lucide-react';
import { createMyTelegramLinkAction } from '@/lib/actions/telegram-link';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';

const FEATURES = [
  { icon: BarChart3, text: 'tg_feat_daily' },
  { icon: PackageX, text: 'tg_feat_stock' },
  { icon: Wallet, text: 'tg_feat_debts' },
  { icon: BellRing, text: 'tg_feat_alert' },
] as const;

export function TelegramLinkView({ status }: { status: { configured: boolean; linked: boolean; username: string | null; bot: string | null } }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setErr(null);
    // Safari/iOS: oynani oldindan ochamiz, so'ng manzilni beramiz.
    const win = window.open('', '_blank');
    const r = await createMyTelegramLinkAction();
    setBusy(false);
    if (!r.url) {
      win?.close();
      setErr(r.error ?? t('imp_errors'));
      return;
    }
    if (win) win.location.href = r.url;
    else window.location.href = r.url;
  }

  return (
    <SettingsSectionPage titleKey="set_telegram">
      <section className="rounded-3xl bg-surface p-5 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#229ED9]/[0.12] text-[#229ED9]">
          <Send size={30} />
        </span>
        <p className="mt-3 text-[20px] font-bold text-ink">{t('tg_bot')}</p>
        {status.bot && <p className="text-[15px] text-warm-gray">@{status.bot}</p>}
        {status.linked ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sage/[0.12] px-3 py-1.5 text-[14px] font-semibold text-sage">
            <CheckCircle2 size={16} /> {t('tg_linked')}{status.username ? ` · @${status.username}` : ''}
          </p>
        ) : (
          <p className="mt-3 text-[15px] text-ink/65">{t('tg_link_hint')}</p>
        )}
        {status.configured ? (
          <div className="mt-5 grid gap-2.5">
            <button
              type="button"
              onClick={connect}
              disabled={busy}
              className="flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#229ED9] text-[17px] font-semibold text-white disabled:opacity-50"
            >
              <Send size={19} /> {status.linked ? t('tg_relink') : t('tg_link')}
            </button>
            <button type="button" onClick={() => router.refresh()} className="flex h-11 items-center justify-center gap-2 text-[15px] text-ink/60">
              <RefreshCw size={16} /> {t('tg_refresh')}
            </button>
          </div>
        ) : (
          <p className="mt-4 rounded-2xl bg-amber/[0.1] px-4 py-3 text-[14px] text-amber">{t('tg_not_configured')}</p>
        )}
        {err && <p className="mt-3 text-[14px] text-danger">{err}</p>}
      </section>

      <section className="rounded-3xl bg-surface p-5">
        <p className="mb-3 text-[17px] font-semibold text-ink">{t('tg_what')}</p>
        <ul className="space-y-3">
          {FEATURES.map((f) => (
            <li key={f.text} className="flex items-center gap-3 text-[15px] text-ink/80">
              <f.icon size={20} className="shrink-0 text-rose" />
              {t(f.text)}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] text-warm-gray">
          {t('tg_commands')}
        </p>
      </section>
    </SettingsSectionPage>
  );
}
