'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Filter, Receipt } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { ReportLineChart } from '@/components/reports/report-chart';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDateTime, formatDate } from '@/lib/utils/format';
import { matchesQuery } from '@/lib/search';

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

  // ✅ YANGI: mobil "Tranzaksiyalar" ko'rinishi (Billz uslubida) — tezkor
  // qidiruv (joriy sahifadagi ma'lumotlar bo'yicha, mijoz tomonida) va
  // filtrlar panelini ko'rsatish/yashirish tugmasi.
  const [showFilters, setShowFilters] = useState(false);
  const [mobileSearch, setMobileSearch] = useState('');

  const filteredData = useMemo(() => {
    const term = mobileSearch.trim().toLowerCase();
    if (!term) return data;
    return data.filter((o: any) => matchesQuery(term, String(o.order_number ?? ''), o.customers?.full_name, o.cashier?.full_name));
  }, [data, mobileSearch]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, any[]>();
    for (const o of filteredData) {
      const key = formatDate(o.created_at);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(o);
    }
    return Array.from(groups.entries());
  }, [filteredData]);

  const todayLabel = formatDate(new Date());
  const yesterdayLabel = formatDate(new Date(Date.now() - 24 * 60 * 60 * 1000));

  function dayLabel(key: string) {
    if (key === todayLabel) return t('transactions_today');
    if (key === yesterdayLabel) return t('transactions_yesterday');
    return key;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('sales_report_title')}</h1>
          <span className="rounded-full bg-rose-soft px-2 py-0.5 text-xs font-data font-semibold text-rose">
            {formatNumber(pagination.total)}
          </span>
        </div>
        <ExportButtons filename="sotuv-hisoboti" data={data} />
      </div>

      {/* ✅ YANGI: mobil tezkor qidiruv + filtr tugmasi bitta qatorda */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            value={mobileSearch}
            onChange={(e) => setMobileSearch(e.target.value)}
            placeholder={t('transactions_search_placeholder')}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5.5 pl-9 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-label={t('filters')}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
            showFilters ? 'border-rose bg-rose-soft text-rose' : 'border-ink/10 bg-surface text-ink/70'
          }`}
        >
          <Filter size={16} className={showFilters ? 'fill-current' : ''} />
        </button>
      </div>

      {(fromDate || toDate) && (
        <div className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-3 py-1.5 text-xs font-data text-ink/70 md:hidden">
          {formatDate(fromDate)} — {formatDate(toDate)}
        </div>
      )}

      <div className={`${showFilters ? 'block' : 'hidden'} md:block`}>
        <DateRangeFilter
          fromDate={fromDate}
          toDate={toDate}
          extraFields={
            <>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('channel_col')}</label>
                <select
                  name="channel"
                  defaultValue={channel ?? ''}
                  className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                >
                  <option value="">{t('all')}</option>
                  <option value="offline">{t('source_offline')}</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('payment_type_col')}</label>
                <select
                  name="paymentType"
                  defaultValue={paymentType ?? ''}
                  className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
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
      </div>

      {/* ✅ YANGI: mobil sana bo'yicha guruhlangan tranzaksiyalar ro'yxati
          (Billz "Транзакции" ekraniga o'xshab) — desktopdagi jadval/diagramma
          o'rniga, ekran kichik bo'lganda. */}
      <div className="md:hidden">
        {groupedByDay.length === 0 ? (
          <div className="rounded-lg border border-dashed border-ink/10 py-10 text-center text-sm text-warm-gray">
            {t('transactions_empty')}
          </div>
        ) : (
          groupedByDay.map(([day, orders]) => (
            <div key={day} className="mb-4 first:mt-0">
              <p className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-warm-gray">
                {dayLabel(day)}
              </p>
              <Card className="divide-y divide-ink/5 overflow-hidden">
                {orders.map((o: any) => {
                  const time = formatDateTime(o.created_at).split(' ')[1] ?? '';
                  const paymentTypeCode = o.payments?.[0]?.payment_type;
                  return (
                    <Link
                      key={o.id}
                      href={`/orders/${o.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors active:bg-rose-soft/30"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink/5 text-ink/60">
                        <Receipt size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-data text-sm font-semibold text-ink">{o.order_number}</span>
                          <span className="font-data text-xs text-warm-gray">{time}</span>
                        </div>
                        <p className="truncate text-xs text-warm-gray">
                          {o.customers?.full_name ?? '—'}
                          <span className="mx-1">·</span>
                          <span className="capitalize">{o.channel}</span>
                          {paymentTypeCode && (
                            <>
                              <span className="mx-1">·</span>
                              {paymentMethodLabels[paymentTypeCode] ?? paymentTypeCode}
                            </>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 font-data text-sm font-semibold text-rose">
                        {formatNumber(Number(o.total_amount))}
                      </span>
                    </Link>
                  );
                })}
              </Card>
            </div>
          ))
        )}
      </div>

      <div className="hidden space-y-6 md:block">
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
        </Card>
      </div>

      <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
    </div>
  );
}
