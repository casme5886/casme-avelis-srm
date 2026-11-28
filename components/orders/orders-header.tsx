'use client';

import { ShoppingBag, DollarSign, Clock, CheckCircle2 } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { useTranslation } from '@/lib/i18n/language-context';

export function OrdersHeader({
  channel,
  totalCount,
  totalRevenue,
  processingCount,
  completedCount,
  title: customTitle,
}: {
  channel?: 'casme' | 'avelis';
  title?: string;
  totalCount: number;
  totalRevenue: number;
  processingCount: number;
  completedCount: number;
}) {
  const { t } = useTranslation();
  const title = customTitle ?? (channel === 'casme' ? t('casme_orders_title') : t('avelis_orders_title'));
  const subtitle = customTitle
    ? t('store_orders_subtitle')
    : channel === 'casme'
      ? t('casme_orders_subtitle')
      : t('avelis_orders_subtitle');

  return (
    <>
      <div>
        <h1 className="font-display text-2xl font-medium text-ink">{title}</h1>
        <p className="text-sm text-warm-gray">{subtitle}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label={t('total_orders')} value={totalCount} suffix={t('unit_pieces')} tone="rose" icon={<ShoppingBag size={20} />} />
        <KpiCard label={t('total_amount')} value={totalRevenue} tone="sage" icon={<DollarSign size={20} />} />
        <KpiCard label={t('status_processing')} value={processingCount} suffix={t('unit_pieces')} tone="amber" icon={<Clock size={20} />} />
        <KpiCard label={t('status_completed')} value={completedCount} suffix={t('unit_pieces')} tone="sage" icon={<CheckCircle2 size={20} />} />
      </div>
    </>
  );
}
