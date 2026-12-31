'use client';

import Link from 'next/link';
import { Truck, CreditCard, Plus, Search } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n/language-context';

export function SuppliersHeader({
  totalSuppliers,
  totalDebt,
  searchTerm,
  showArchived,
}: {
  totalSuppliers: number;
  totalDebt: number;
  searchTerm?: string;
  showArchived?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('suppliers_title')}</h1>
          <p className="text-sm text-warm-gray">{t('suppliers_subtitle')}</p>
        </div>
        <Link href="/suppliers/new">
          <Button>
            <Plus size={16} className="mr-1.5" />
            {t('new_supplier')}
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label={t('total_suppliers')} value={totalSuppliers} suffix={t('unit_pieces')} tone="rose" icon={<Truck size={20} />} />
        <KpiCard label={t('our_debt')} value={totalDebt} tone="amber" icon={<CreditCard size={20} />} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="max-w-sm flex-1">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input
              type="search"
              name="q"
              defaultValue={searchTerm}
              placeholder={t('search')}
              className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5.5 pl-9 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
          </div>
        </form>

        <Link
          href={showArchived ? '/suppliers' : '/suppliers?archived=1'}
          className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
            showArchived ? 'border-rose bg-rose text-white' : 'border-ink/10 bg-surface text-ink hover:bg-ink/5'
          }`}
        >
          {t('show_archived_suppliers')}
        </Link>
      </div>
    </>
  );
}
