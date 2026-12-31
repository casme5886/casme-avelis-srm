'use client';

import Link from 'next/link';
import { ImageOff } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate } from '@/lib/utils/format';

export function ReturnsPageBody({
  returns,
  pagination,
  reasonSearch,
  fromDate,
  toDate,
  coverImages,
}: {
  returns: any[];
  pagination: { page: number; totalPages: number; total: number };
  reasonSearch?: string;
  fromDate?: string;
  toDate?: string;
  coverImages: Record<string, { url: string; altText: string | null }>;
}) {
  const { t } = useTranslation();

  const exportData = returns.map((r: any) => ({
    Buyurtma: r.orders?.order_number ?? '',
    Mahsulot: r.products?.name_i18n?.uz,
    Miqdor: r.quantity,
    Sabab: r.reason ?? '',
    Holat: r.is_resellable ? 'Omborga qaytdi' : 'Brakka chiqdi',
    Qaytarilgan: Number(r.refund_amount ?? 0),
    'Kim bajardi': r.profiles?.full_name ?? '',
    Sana: r.created_at,
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('returns_title')}</h1>
          <p className="text-sm text-warm-gray">
            {pagination.total} {t('records_word')}
          </p>
        </div>
        <Link href="/returns/new">
          <Button size="sm">+ {t('new_return')}</Button>
        </Link>
      </div>

      <DateRangeFilter
        fromDate={fromDate}
        toDate={toDate}
        extraFields={
          <div>
            <input type="hidden" name="view" value="history" />
            <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('reason')}</label>
            <input
              type="search"
              name="reason"
              defaultValue={reasonSearch}
              placeholder={t('search_by_reason')}
              className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
          </div>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex justify-end border-b border-ink/10 px-4 py-2">
          <ExportButtons filename="qaytarishlar" data={exportData} />
        </div>
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('order_col')}</th>
                <th className="px-4 py-3 font-medium">{t('product')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('quantity')}</th>
                <th className="px-4 py-3 font-medium">{t('reason')}</th>
                <th className="px-4 py-3 font-medium">{t('status')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('refund')}</th>
                <th className="px-4 py-3 font-medium">{t('processed_by_col')}</th>
                <th className="px-4 py-3 font-medium">{t('date_col')}</th>
              </tr>
            </thead>
            <tbody>
              {returns.map((r: any) => {
                const cover = coverImages[r.product_id];
                return (
                  <tr key={r.id} className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30">
                    <td className="px-4 py-3">
                      <Link href={`/returns/${r.id}`} className="font-data text-rose hover:underline">
                        {r.orders?.order_number ?? '—'}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 shrink-0 overflow-hidden rounded border border-ink/10 bg-ink/5">
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={cover.url} alt={cover.altText ?? ''} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-warm-gray">
                              <ImageOff size={12} />
                            </div>
                          )}
                        </div>
                        <span>{r.products?.name_i18n?.uz}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-data">{r.quantity}</td>
                    <td className="px-4 py-3 text-warm-gray">{r.reason ?? '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={r.is_resellable ? 'positive' : 'warning'}>
                        {r.is_resellable ? t('returned_to_stock') : t('became_defect')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-data">
                      {r.refund_amount > 0 ? formatNumber(Number(r.refund_amount)) : '—'}
                    </td>
                    <td className="px-4 py-3 text-warm-gray">{r.profiles?.full_name ?? '—'}</td>
                    <td className="px-4 py-3 text-warm-gray">{formatDate(r.created_at)}</td>
                  </tr>
                );
              })}
              {returns.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-warm-gray">
                    {t('return_not_found')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot,
            buyurtma, miqdor va holat bilan qator. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {returns.map((r: any) => {
            const cover = coverImages[r.product_id];
            return (
              <li key={r.id}>
                <Link
                  href={`/returns/${r.id}`}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors active:bg-rose-soft/30"
                >
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-ink/10 bg-ink/5">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover.url} alt={cover.altText ?? ''} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-warm-gray">
                        <ImageOff size={16} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-semibold text-ink">{r.products?.name_i18n?.uz}</p>
                      <Badge tone={r.is_resellable ? 'positive' : 'warning'}>
                        {r.is_resellable ? t('returned_to_stock') : t('became_defect')}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-data text-xs text-rose">{r.orders?.order_number ?? '—'}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="text-warm-gray">{r.quantity} {t('unit_pieces')}</span>
                      {r.refund_amount > 0 && (
                        <span className="font-data text-ink">{formatNumber(Number(r.refund_amount))}</span>
                      )}
                      <span className="text-warm-gray">{formatDate(r.created_at)}</span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
          {returns.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-warm-gray">{t('return_not_found')}</li>
          )}
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
