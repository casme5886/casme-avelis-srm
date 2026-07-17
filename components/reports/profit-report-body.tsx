'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { ReportBarChart } from '@/components/reports/report-chart';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';

export function ProfitReportBody({
  byChannel,
  chartData,
  exportData,
  totals,
  totalExpenses,
  netProfit,
  fromDate,
  toDate,
}: {
  byChannel: Record<string, { revenue: number; cost: number; profit: number }>;
  chartData: any[];
  exportData: Record<string, unknown>[];
  totals: { revenue: number; cost: number; profit: number };
  totalExpenses: number;
  netProfit: number;
  fromDate?: string;
  toDate?: string;
}) {
  const { t } = useTranslation();
  const marginPercent = totals.revenue > 0 ? (netProfit / totals.revenue) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-medium">{t('profit_report_title')}</h1>
        <ExportButtons filename="foyda-hisoboti" data={exportData} />
      </div>

      <DateRangeFilter fromDate={fromDate} toDate={toDate} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryBox label={t('revenue')} value={totals.revenue} />
        <SummaryBox label={t('cost')} value={totals.cost} />
        <SummaryBox label={t('gross_profit')} value={totals.profit} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryBox label={t('operating_expenses_label')} value={-totalExpenses} tone="amber" />
        <SummaryBox label={t('true_net_profit_label')} value={netProfit} tone="sage" large />
        <SummaryBox
          label={t('margin_percent')}
          value={marginPercent}
          suffix="%"
          tone={marginPercent >= 0 ? 'sage' : 'amber'}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('profit_by_channel')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ReportBarChart data={chartData} xKey="channel" yKey="profit" />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <TableScroll>
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('sales_channel')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('revenue')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('cost')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('gross_profit')}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(byChannel).map(([channel, v]) => (
                <tr key={channel} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-3 capitalize">{channel}</td>
                  <td className="px-4 py-3 text-right font-data">{formatNumber(v.revenue)}</td>
                  <td className="px-4 py-3 text-right font-data text-warm-gray">{formatNumber(v.cost)}</td>
                  <td className="px-4 py-3 text-right font-data text-sage">{formatNumber(v.profit)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-ink/10 bg-porcelain font-medium">
                <td className="px-4 py-3">{t('total')}</td>
                <td className="px-4 py-3 text-right font-data">{formatNumber(totals.revenue)}</td>
                <td className="px-4 py-3 text-right font-data">{formatNumber(totals.cost)}</td>
                <td className="px-4 py-3 text-right font-data">{formatNumber(totals.profit)}</td>
              </tr>
            </tfoot>
          </table>
        </TableScroll>
      </Card>
    </div>
  );
}

function SummaryBox({
  label,
  value,
  suffix = "so'm",
  tone,
  large,
}: {
  label: string;
  value: number;
  suffix?: string;
  tone?: 'sage' | 'amber';
  large?: boolean;
}) {
  const toneClass = tone === 'sage' ? 'text-sage' : tone === 'amber' ? 'text-amber' : 'text-ink';
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-xs uppercase tracking-wide text-warm-gray">{label}</p>
        <p className={`mt-1 font-data font-medium ${toneClass} ${large ? 'text-2xl' : 'text-xl'}`}>
          {formatNumber(value)} {suffix}
        </p>
      </CardContent>
    </Card>
  );
}
