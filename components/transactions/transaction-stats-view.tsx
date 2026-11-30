'use client';

import Link from 'next/link';
import { ChevronLeft, List, Banknote, Wallet, HandCoins } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate } from '@/lib/utils/format';
import { parseDateKey } from '@/components/dashboard/dashboard-date-picker';
import type { TransactionStats } from '@/lib/actions/transactions';

function Card({
  icon,
  title,
  value,
  unit,
  rows,
}: {
  icon: React.ReactNode;
  title: string;
  value: number;
  unit: string;
  rows?: { label: string; value: number; unit: string }[];
}) {
  return (
    <section className="overflow-hidden rounded-3xl bg-surface shadow-sm">
      <div className="flex items-center gap-4 px-5 py-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-rose-soft text-rose">{icon}</span>
        <div className="min-w-0">
          <p className="text-lg font-semibold text-ink">{title}</p>
          <p className="font-data text-2xl font-bold text-rose">
            {formatNumber(Math.round(value))} <span className="text-base font-semibold text-warm-gray">{unit}</span>
          </p>
        </div>
      </div>
      {rows?.map((r) => (
        <div key={r.label} className="flex items-center justify-between border-t border-ink/[0.06] px-5 py-4 text-[15px]">
          <span className="text-ink/75">{r.label}</span>
          <span className="font-data font-medium text-rose">
            {formatNumber(Math.round(r.value))} {r.unit}
          </span>
        </div>
      ))}
    </section>
  );
}

export function TransactionStatsView({
  stats,
  from,
  to,
  paymentLabels,
}: {
  stats: TransactionStats;
  from: string;
  to: string;
  paymentLabels: Record<string, string>;
}) {
  const { t } = useTranslation();
  const pcs = t('tx_pcs');
  const range =
    from === to ? formatDate(parseDateKey(from)) : `${formatDate(parseDateKey(from))} — ${formatDate(parseDateKey(to))}`;

  const paymentRows = stats.byPayment
    .filter((p) => p.code !== 'qarz')
    .map((p) => ({ label: paymentLabels[p.code] ?? p.code, value: p.amount, unit: 'UZS' }));

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-8 animate-fade-in sm:mx-auto sm:mt-0 sm:max-w-2xl">
      <div data-own-header className="flex items-center rounded-b-3xl bg-surface px-2 py-3 shadow-sm sm:rounded-3xl">
        <Link
          href={`/transactions?from=${from}&to=${to}`}
          aria-label={t('back')}
          className="flex h-10 w-10 items-center justify-center text-rose"
        >
          <ChevronLeft size={26} />
        </Link>
        <div className="flex-1 pr-10 text-center">
          <p className="text-lg font-semibold text-ink">{t('tx_stats')}</p>
          <p className="font-data text-sm text-warm-gray">{range}</p>
        </div>
      </div>

      <Card
        icon={<List size={24} />}
        title={t('nav_transactions')}
        value={stats.transactions}
        unit={pcs}
        rows={[
          { label: t('tx_items'), value: stats.items, unit: pcs },
          { label: t('tx_returns'), value: stats.returns, unit: pcs },
          { label: t('tx_returns_sum'), value: stats.returnsAmount, unit: 'UZS' },
        ]}
      />

      <Card
        icon={<Banknote size={24} />}
        title={t('tx_total')}
        value={stats.total}
        unit="UZS"
        rows={[...paymentRows, { label: t('tx_on_debt'), value: stats.debt, unit: 'UZS' }]}
      />

      <Card
        icon={<Wallet size={24} />}
        title={t('tx_customer_balance')}
        value={stats.bonusEarned - stats.bonusSpent}
        unit="UZS"
        rows={[
          { label: t('tx_bonus_earned'), value: stats.bonusEarned, unit: 'UZS' },
          { label: t('tx_bonus_spent'), value: stats.bonusSpent, unit: 'UZS' },
        ]}
      />

      <Card icon={<HandCoins size={24} />} title={t('tx_debt_repaid')} value={stats.debtRepaid} unit="UZS" />
    </div>
  );
}
