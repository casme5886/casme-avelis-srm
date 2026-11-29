'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { ReceiptText, CheckCircle2, Clock, Phone, Send } from 'lucide-react';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';

const STEPS = ['fis_step1', 'fis_step2', 'fis_step3', 'fis_step4'] as const;

export function FiscalView({ supportPhone, supportTelegram }: { supportPhone: string; supportTelegram: string }) {
  const { t } = useTranslation();
  return (
    <SettingsSectionPage titleKey="set_fiscal">
      <section className="rounded-3xl bg-surface p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose/[0.12] text-rose">
            <ReceiptText size={24} />
          </span>
          <div>
            <p className="text-[18px] font-semibold text-ink">{t('fis_title')}</p>
            <p className="flex items-center gap-1.5 text-[14px] text-amber">
              <Clock size={15} /> {t('fis_not_connected')}
            </p>
          </div>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed text-ink/70">
          {t('fis_intro')}
        </p>
      </section>

      <section className="rounded-3xl bg-surface p-5">
        <p className="mb-3 text-[17px] font-semibold text-ink">{t('fis_how')}</p>
        <ol className="space-y-3">
          {STEPS.map((s, i) => (
            <li key={i} className="flex gap-3 text-[15px] text-ink/80">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose/[0.1] text-[14px] font-semibold text-rose">{i + 1}</span>
              <span className="pt-0.5">{t(s)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-sage/[0.08] px-4 py-3 text-[14px] text-ink/70">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-sage" />
          {t('fis_until')}
        </p>
      </section>

      <section className="rounded-3xl bg-surface p-5">
        <p className="text-[17px] font-semibold text-ink">{t('fis_request')}</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          <a href={`tel:${supportPhone.replace(/\s/g, '')}`} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-rose text-[16px] font-semibold text-white">
            <Phone size={18} /> {supportPhone}
          </a>
          {supportTelegram && (
            <a href={`https://t.me/${supportTelegram.replace(/^@/, '')}`} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-ink/[0.06] text-[16px] font-semibold text-ink/80">
              <Send size={18} /> Telegram
            </a>
          )}
        </div>
      </section>
    </SettingsSectionPage>
  );
}
