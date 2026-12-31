'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ExportButtons } from '@/components/reports/export-buttons';
import { PeriodActions } from '@/components/accounting/period-actions';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate, formatDateTime } from '@/lib/utils/format';

export function PeriodDetailBody({
  period,
  dashboard,
  auditTrail,
  isAdmin,
}: {
  period: any;
  dashboard: any;
  auditTrail: any[];
  isAdmin: boolean;
}) {
  const { t } = useTranslation();

  const auditExportData = auditTrail.map((a: any) => ({
    Amal: a.action,
    Kim: a.profiles?.full_name ?? '',
    Sana: a.created_at,
    Sabab: a.new_data?.reason ?? '',
  }));

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">
            {formatDate(period.period_start)} —{' '}
            {formatDate(period.period_end)}
          </h1>
        </div>
        <Badge tone={period.status === 'open' ? 'positive' : 'neutral'}>
          {period.status === 'open' ? t('period_open') : t('period_closed')}
        </Badge>
      </div>

      {period.status === 'closed' && (
        <div className="rounded bg-amber-soft px-3 py-2 text-sm text-amber">
          ⚠️ {t('period_closed_warning')}
        </div>
      )}

      {dashboard && (
        <Card>
          <CardHeader>
            <CardTitle>{t('period_summary')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label={t('revenue')} value={dashboard.totalRevenue} />
            <Row label={t('cost')} value={dashboard.totalCost} />
            <Row label={t('gross_profit')} value={dashboard.grossProfit} />
            <Row label={t('nav_reports_expenses')} value={dashboard.totalExpenses} />
            <Row label={t('net_profit')} value={dashboard.netProfit} bold />
            <Row label={t('net_cash_flow')} value={dashboard.netCashFlow} />
          </CardContent>
        </Card>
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

      <Card>
        <CardHeader>
          <CardTitle>{t('management')}</CardTitle>
        </CardHeader>
        <CardContent>
          <PeriodActions periodId={period.id} status={period.status} isAdmin={isAdmin} periodEnd={period.period_end} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t('history_title')}</CardTitle>
          {auditTrail.length > 0 && <ExportButtons filename="davr-tarixi" data={auditExportData} />}
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {auditTrail.map((a: any) => (
            <div key={a.id} className="border-b border-ink/5 pb-2 last:border-0">
              <div className="flex justify-between">
                <span className="font-medium capitalize">{a.action}</span>
                <span className="font-data text-xs text-warm-gray">
                  {formatDateTime(a.created_at)}
                </span>
              </div>
              <p className="text-warm-gray">{a.profiles?.full_name ?? t('unknown')}</p>
              {a.new_data?.reason && (
                <p className="mt-1 text-xs italic text-amber">
                  {t('reason_label')}: {a.new_data.reason}
                </p>
              )}
            </div>
          ))}
          {auditTrail.length === 0 && <p className="text-warm-gray">{t('no_history')}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-between">
      <span className="text-warm-gray">{label}</span>
      <span className={`font-data ${bold ? 'font-semibold' : 'font-medium'}`}>
        {formatNumber(value)} {t('som')}
      </span>
    </div>
  );
}
