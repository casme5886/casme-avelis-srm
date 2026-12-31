'use client';

import Link from 'next/link';
import { Users, CreditCard, AlertCircle, Plus, Search } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { formatNumber } from '@/lib/utils/format';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n/language-context';
import { useRouter } from 'next/navigation';
import { CustomerQrScan, QrIcon } from './customer-qr-scan';

export function CustomersHeader({
  totalCustomers,
  isManager,
  debtorsCount,
  totalDebt,
  searchTerm,
  sourceFilter,
}: {
  totalCustomers: number;
  isManager: boolean;
  debtorsCount: number;
  totalDebt: number;
  searchTerm?: string;
  sourceFilter?: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('customers_title')}</h1>
          <p className="text-sm text-warm-gray">{t('customers_subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <CustomerQrScan
            onAdded={(c) => router.push(`/customers/${c.id}`)}
            render={(open, busy) => (
              <Button variant="secondary" onClick={open} disabled={busy}>
                <QrIcon size={16} />
                <span className="ml-1.5">{t('cq_by_qr')}</span>
              </Button>
            )}
          />
          <Link href="/customers/new">
            <Button>
              <Plus size={16} className="mr-1.5" />
              {t('new_customer')}
            </Button>
          </Link>
        </div>
      </div>

      {/* Telefonda: bitta ixcham kartochka (3 ustun) */}
      <div className="grid grid-cols-3 divide-x divide-ink/[0.06] rounded-[22px] bg-surface py-3.5 sm:hidden">
        <div className="px-3 text-center">
          <p className="text-[20px] font-bold text-rose">{formatNumber(totalCustomers)}</p>
          <p className="text-[12px] text-warm-gray">{t('total_customers')}</p>
        </div>
        {isManager && (
          <>
            <div className="px-3 text-center">
              <p className="text-[20px] font-bold text-amber">{formatNumber(debtorsCount)}</p>
              <p className="text-[12px] text-warm-gray">{t('debtors')}</p>
            </div>
            <div className="px-3 text-center">
              <p className="truncate text-[20px] font-bold text-amber">{formatNumber(totalDebt)}</p>
              <p className="text-[12px] text-warm-gray">{t('total_debt')}</p>
            </div>
          </>
        )}
      </div>

      <div className="hidden grid-cols-1 gap-4 sm:grid sm:grid-cols-3">
        <KpiCard label={t('total_customers')} value={totalCustomers} suffix={t('unit_pieces')} tone="rose" icon={<Users size={20} />} />
        {isManager && (
          <>
            <KpiCard label={t('debtors')} value={debtorsCount} suffix={t('unit_pieces')} tone="amber" icon={<AlertCircle size={20} />} />
            <KpiCard label={t('total_debt')} value={totalDebt} tone="amber" icon={<CreditCard size={20} />} />
          </>
        )}
      </div>

      <form className="flex flex-wrap gap-3">
        <div className="relative max-w-sm flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            name="q"
            defaultValue={searchTerm}
            placeholder={t('search')}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5.5 pl-9 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
        </div>
        <select
          name="source"
          defaultValue={sourceFilter ?? ''}
          className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        >
          <option value="">{t('all_sources')}</option>
          <option value="offline">{t('source_offline')}</option>
          <option value="boshqa">{t('source_other')}</option>
        </select>
        <Button type="submit" variant="secondary">
          {t('filter_button')}
        </Button>
      </form>
    </>
  );
}
