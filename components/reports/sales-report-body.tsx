'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { ReportLineChart } from '@/components/reports/report-chart';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDateTime } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function SalesReportBody({
  data,
  chart,
  pagination,
  fromDate,
  toDate,
  channel,
  paymentType,
  paymentBreakdown,
  paymentMethodLabels,
  paymentMethods,
}: {
  data: any[];
  chart: any[];
  pagination: { page: number; totalPages: number; total: number };
  fromDate?: string;
  toDate?: string;
  channel?: string;
  paymentType?: string;
  paymentBreakdown: { byType: Record<string, { amount: number; count: number }>; totalAmount: number };
  paymentMethodLabels: Record<string, string>;
  paymentMethods: { code: string; display_name: string }[];
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];
  const paymentRows = Object.entries(paymentBreakdown.byType).sort((a, b) => b[1].amount - a[1].amount);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-medium">{t('sales_report_title')}</h1>
        <ExportButtons filename="sotuv-hisoboti" data={data} />
      </div>

      <DateRangeFilter
        fromDate={fromDate}
        toDate={toDate}
        extraFields={
          <>
            <div>
              <label className="mb-1 block text-xs text-warm-gray">{t('channel_col')}</label>
              <select
                name="channel"
                defaultValue={channel ?? ''}
                className="rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
              >
                <option value="">{t('all')}</option>
                <option value="casme">Casme</option>
                <option value="avelis">Avelis</option>
                <option value="offline">{t('source_offline')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-warm-gray">{t('payment_type_col')}</label>
              <select
                name="paymentType"
                defaultValue={paymentType ?? ''}
                className="rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
              >
                <option value="">{t('all')}</option>
                {paymentMethods.map((pm) => (
                  <option key={pm.code} value={pm.code}>
                    {pm.display_name}
                  </option>
                ))}
              </select>
            </div>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{t('daily_revenue_trend')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ReportLineChart data={chart} xKey="day" yKey="revenue" />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>{t('by_payment_type')}</CardTitle>
        </CardHeader>
        <TableScroll>
          <table className="w-full min-w-[480px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-2 font-medium">{t('payment_type_col')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('transactions_count')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('amount_col')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('share_percent')}</th>
              </tr>
            </thead>
            <tbody>
              {paymentRows.map(([type, v]) => (
                <tr key={type} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-2 font-medium capitalize">
                    {paymentMethodLabels[type] ?? type.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-2 text-right font-data">{v.count}</td>
                  <td className="px-4 py-2 text-right font-data">{formatNumber(v.amount)}</td>
                  <td className="px-4 py-2 text-right font-data text-warm-gray">
                    {paymentBreakdown.totalAmount > 0
                      ? `${((v.amount / paymentBreakdown.totalAmount) * 100).toFixed(1)}%`
                      : '—'}
                  </td>
                </tr>
              ))}
              {paymentRows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-warm-gray">
                    {t('no_data')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
      </Card>

      <Card className="overflow-hidden">
        <TableScroll>
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('order_col')}</th>
                <th className="px-4 py-3 font-medium">{t('channel_col')}</th>
                <th className="px-4 py-3 font-medium">{t('customer_col')}</th>
                <th className="px-4 py-3 font-medium">{t('cashier_col')}</th>
                <th className="px-4 py-3 font-medium">{t('payment_type_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('amount_col')}</th>
                <th className="px-4 py-3 font-medium">{t('date_col')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((o: any) => {
                const itemsTooltip = (o.order_items ?? [])
                  .map((oi: any) => `${oi.products?.name_i18n?.uz ?? '—'} × ${oi.quantity}`)
                  .join('\n');
                const paymentTypeCode = o.payments?.[0]?.payment_type;
                return (
                  <tr key={o.id} className="border-b border-ink/5 last:border-0">
                    <td className="px-4 py-3" title={itemsTooltip || undefined}>
                      <Link href={`/orders/${o.id}`} className="font-data text-rose hover:underline">
                        {o.order_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 capitalize">{o.channel}</td>
                    <td className="px-4 py-3 text-warm-gray">{o.customers?.full_name ?? '—'}</td>
                    <td className="px-4 py-3 text-warm-gray">{o.cashier?.full_name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={o.payment_status === 'paid' ? 'positive' : 'warning'}>
                        {paymentTypeCode ? (paymentMethodLabels[paymentTypeCode] ?? paymentTypeCode) : '—'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-data">
                      {formatNumber(Number(o.total_amount))}
                    </td>
                    <td className="px-4 py-3 font-data text-warm-gray">
                      {formatDateTime(o.created_at)}
                    </td>
                  </tr>
                );
              })}
              {data.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-warm-gray">
                    {t('no_data')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
