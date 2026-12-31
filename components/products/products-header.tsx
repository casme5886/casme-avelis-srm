'use client';

import Link from 'next/link';
import { Package, AlertTriangle, Clock, Archive } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { useTranslation } from '@/lib/i18n/language-context';

export function ProductsHeader({
  totalCount,
  lowStockCount,
  expiringCount,
  archivedCount,
}: {
  totalCount: number;
  lowStockCount: number;
  expiringCount: number;
  archivedCount: number;
}) {
  const { t } = useTranslation();

  return (
    <>
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('products_title')}</h1>
        <p className="hidden text-sm text-warm-gray sm:block">{t('products_subtitle')}</p>
      </div>

      <div className="hidden gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label={t('total_products')} value={totalCount} suffix={t('unit_pieces')} tone="rose" icon={<Package size={20} />} />
        <KpiCard label={t('low_stock')} value={lowStockCount} suffix={t('unit_pieces')} tone="amber" icon={<AlertTriangle size={20} />} />
        <Link href="/products/expiring">
          <KpiCard label={t('expiring_soon')} value={expiringCount} suffix={t('unit_pieces')} tone="amber" icon={<Clock size={20} />} />
        </Link>
        <KpiCard label={t('archived')} value={archivedCount} suffix={t('unit_pieces')} tone="sage" icon={<Archive size={20} />} />
      </div>
    </>
  );
}
