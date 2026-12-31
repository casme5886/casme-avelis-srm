'use client';

import { Warehouse, AlertTriangle, DollarSign } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { useTranslation } from '@/lib/i18n/language-context';

export function WarehouseStockHeader({
  totalRows,
  lowStockCount,
  valuation,
}: {
  totalRows: number;
  lowStockCount: number;
  valuation: number | null;
}) {
  const { t } = useTranslation();

  return (
    <>
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('warehouse_stock_title')}</h1>
        <p className="text-sm text-warm-gray">{t('warehouse_stock_subtitle')}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <KpiCard label={t('product_rows')} value={totalRows} suffix={t('unit_pieces')} tone="rose" icon={<Warehouse size={20} />} />
        <KpiCard label={t('low_stock')} value={lowStockCount} suffix={t('unit_pieces')} tone="amber" icon={<AlertTriangle size={20} />} />
        {valuation !== null && (
          <KpiCard label={t('warehouse_valuation')} value={valuation} tone="sage" icon={<DollarSign size={20} />} />
        )}
      </div>
    </>
  );
}
