'use client';

import Link from 'next/link';
import { Users, CreditCard, AlertCircle, Plus, Search } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n/language-context';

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

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">{t('customers_title')}</h1>
          <p className="text-sm text-warm-gray">{t('customers_subtitle')}</p>
        </div>
        <Link href="/customers/new">
          <Button>
            <Plus size={16} className="mr-1.5" />
            {t('new_customer')}
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
            className="w-full rounded-lg border border-ink/10 bg-surface py-2.5 pl-9 pr-3 text-sm outline-none focus:border-rose"
          />
        </div>
        <select
          name="source"
          defaultValue={sourceFilter ?? ''}
          className="rounded-lg border border-ink/10 bg-surface px-3 py-2.5 text-sm outline-none focus:border-rose"
        >
          <option value="">{t('all_sources')}</option>
          <option value="casme">Casme</option>
          <option value="avelis">Avelis</option>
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
