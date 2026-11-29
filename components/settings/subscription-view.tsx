'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { Crown, CalendarClock, Store, Phone, Send } from 'lucide-react';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';
import { formatNumber } from '@/lib/utils/format';
import type { TranslationKey } from '@/lib/i18n/translations';
import { MODULES, moduleInPlan, moduleOn } from '@/lib/tenant/plans';
import { Check, Minus } from 'lucide-react';

type T = {
  name: string;
  slug: string;
  plan_name: string;
  max_stores: number;
  monthly_price: number;
  expires_at: string | null;
  status: string;
  modules?: Record<string, boolean>;
  is_trial?: boolean;
  billing_period?: 'monthly' | 'yearly';
};

function daysLeft(d: string | null) {
  if (!d) return null;
  return Math.ceil((new Date(d + 'T23:59:59+05:00').getTime() - Date.now()) / 86400000);
}

export function SubscriptionView({
  tenant,
  payments,
  storesUsed,
  supportPhone,
  supportTelegram,
}: {
  tenant: T | null;
  payments: { id: string; amount: number; months: number; paid_at: string; note: string | null }[];
  storesUsed: number;
  supportPhone: string;
  supportTelegram: string;
}) {
  const { t } = useTranslation();
  const left = daysLeft(tenant?.expires_at ?? null);
  const pct = left === null ? 100 : Math.max(0, Math.min(100, (left / 30) * 100));
  const tone = left === null || left > 7 ? 'bg-sage' : left > 0 ? 'bg-amber' : 'bg-danger';

  return (
    <SettingsSectionPage titleKey="set_subscription">
      <section className="rounded-3xl bg-surface p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose/[0.12] text-rose">
            <Crown size={24} />
          </span>
          <div>
            <p className="text-[13px] text-warm-gray">{t('sub_plan')}</p>
            <p className="text-[22px] font-bold text-ink">
              {tenant?.is_trial ? (tenant.plan_name === 'Sinov' ? t('sub_trial') : `${tenant.plan_name} · ${t('sub_trial_suffix')}`) : (tenant?.plan_name ?? '—')}
            </p>
          </div>
          {tenant && tenant.monthly_price > 0 && (
            <p className="ml-auto text-right text-[15px] font-semibold text-ink">
              {formatNumber(tenant.billing_period === 'yearly' ? tenant.monthly_price * 12 : tenant.monthly_price)}
              <span className="block text-[12px] font-normal text-warm-gray">{t('som')} / {tenant.billing_period === 'yearly' ? t('sub_year') : t('sub_month')}</span>
            </p>
          )}
        </div>

        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-[15px]">
            <span className="flex items-center gap-2 text-ink/70">
              <CalendarClock size={18} className="text-rose" /> {t('sub_expires')}
            </span>
            <span className="font-semibold text-ink">
              {tenant?.expires_at ? tenant.expires_at.split('-').reverse().join('.') : t('sub_unlimited')}
              {left !== null && (
                <span className={`ml-2 text-[13px] ${left > 7 ? 'text-sage' : left > 0 ? 'text-amber' : 'text-danger'}`}>
                  {left > 0 ? t('sub_days_left').replace('{n}', String(left)) : t('sub_ended')}
                </span>
              )}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink/[0.07]">
            <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-[15px]">
          <span className="flex items-center gap-2 text-ink/70">
            <Store size={18} className="text-rose" /> {t('sub_stores')}
          </span>
          <span className="font-semibold text-ink">
            {storesUsed} / {tenant?.max_stores ?? 1}
          </span>
        </div>
      </section>

      {tenant && (
        <section className="rounded-3xl bg-surface p-5">
          <p className="text-[17px] font-semibold text-ink">{t('sub_features')}</p>
          <ul className="mt-3 space-y-2.5">
            {MODULES.map((m) => {
              const on = moduleOn(tenant.modules, m.key);
              const extra = tenant.modules?.[m.key] === true && !moduleInPlan(m.key, tenant.plan_name);
              return (
                <li key={m.key} className={`flex items-center gap-2.5 text-[15px] ${on ? 'text-ink' : 'text-ink/35'}`}>
                  {on ? <Check size={18} className="shrink-0 text-sage" strokeWidth={3} /> : <Minus size={18} className="shrink-0" />}
                  <span className="flex-1">{t(`mod_${m.key}` as TranslationKey)}</span>
                  {extra && <span className="rounded-full bg-rose/[0.1] px-2 py-0.5 text-[12px] font-semibold text-rose">{t('sub_addon')}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="rounded-3xl bg-surface p-5">
        <p className="text-[17px] font-semibold text-ink">{t('sub_upgrade')}</p>
        <p className="mt-1 text-[15px] text-warm-gray">{t('sub_upgrade_hint')}</p>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <a href={`tel:${supportPhone.replace(/\s/g, '')}`} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-rose text-[16px] font-semibold text-white">
            <Phone size={18} /> {supportPhone}
          </a>
          {supportTelegram && (
            <a
              href={`https://t.me/${supportTelegram.replace(/^@/, '')}`}
              target="_blank"
              rel="noreferrer"
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-ink/[0.06] text-[16px] font-semibold text-ink/80"
            >
              <Send size={18} /> Telegram
            </a>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl bg-surface">
        <p className="border-b border-ink/[0.06] px-5 py-4 text-[17px] font-semibold text-ink">{t('sub_history')}</p>
        {payments.length === 0 ? (
          <p className="px-5 py-6 text-center text-[15px] text-warm-gray">{t('sub_no_payments')}</p>
        ) : (
          payments.map((p, i) => (
            <div key={p.id} className={`flex items-center justify-between px-5 py-3 ${i ? 'border-t border-ink/[0.06]' : ''}`}>
              <span className="text-[15px] text-ink/80">
                {p.paid_at.split('-').reverse().join('.')} · {p.months} {t('months_short')}
              </span>
              <span className="text-[15px] font-semibold text-ink">{formatNumber(p.amount)} {t('som')}</span>
            </div>
          ))
        )}
      </section>
    </SettingsSectionPage>
  );
}
