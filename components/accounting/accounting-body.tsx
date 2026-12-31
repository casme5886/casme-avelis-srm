'use client';

import Link from 'next/link';
import { Landmark, TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { ExportButtons } from '@/components/reports/export-buttons';
import { OpenPeriodForm } from '@/components/accounting/open-period-form';
import { PeriodActions } from '@/components/accounting/period-actions';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatDate, formatNumber } from '@/lib/utils/format';

export function AccountingBody({
  periods,
  dashboard,
  isAdmin,
}: {
  periods: any[];
  dashboard: any;
  isAdmin: boolean;
}) {
  const { t } = useTranslation();

  const periodsExportData = periods.map((p: any) => ({
    Boshlanish: p.period_start,
    Tugash: p.period_end,
    Holat: p.status === 'open' ? 'Ochiq' : 'Yopiq',
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('accounting_title')}</h1>
        <p className="text-sm text-warm-gray">{t('accounting_subtitle')}</p>
      </div>

      {dashboard && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label={t('revenue')} value={dashboard.totalRevenue} tone="rose" icon={<TrendingUp size={20} />} />
          <KpiCard label={t('gross_profit')} value={dashboard.grossProfit} tone="sage" icon={<Wallet size={20} />} />
          <KpiCard label={t('nav_reports_expenses')} value={dashboard.totalExpenses} tone="amber" icon={<TrendingDown size={20} />} />
          <KpiCard label={t('net_profit')} value={dashboard.netProfit} tone="sage" icon={<Landmark size={20} />} />
        </div>
      )}

      {dashboard && Object.keys(dashboard.profitByChannel).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('profit_by_channel')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(dashboard.profitByChannel)
              .sort((a: any, b: any) => b[1] - a[1])
              .map(([channel, profit]: any) => (
                <div key={channel} className="flex justify-between text-sm">
                  <span className="capitalize">{channel}</span>
                  <span className="font-data font-medium text-sage">{formatNumber(profit)} {t('som')}</span>
                </div>
              ))}
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>{t('open_new_period')}</CardTitle>
          </CardHeader>
          <CardContent>
            <OpenPeriodForm />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t('periods_history')}</CardTitle>
          {periods.length > 0 && <ExportButtons filename="hisob-kitob-davrlari" data={periodsExportData} />}
        </CardHeader>
        <CardContent className="space-y-3">
          {periods.length === 0 ? (
            <EmptyState title={t('no_period_yet')} description={t('no_period_yet_desc')} />
          ) : (
            periods.map((p: any) => (
              <div
                key={p.id}
                className="flex flex-col gap-2 border-b border-ink/5 pb-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <Link href={`/accounting/${p.id}`} className="font-data font-medium text-ink hover:text-rose hover:underline">
                    {formatDate(p.period_start)} —{' '}
                    {formatDate(p.period_end)}
                  </Link>
                  <div className="mt-1">
                    <Badge tone={p.status === 'open' ? 'positive' : 'neutral'}>
                      {p.status === 'open' ? t('period_open') : t('period_closed')}
                    </Badge>
                  </div>
                </div>
                <PeriodActions periodId={p.id} status={p.status} isAdmin={isAdmin} periodEnd={p.period_end} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
