'use client';

import Link from 'next/link';
import { ImageOff } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate } from '@/lib/utils/format';

export function DefectsPageBody({
  defects,
  pagination,
  totalCostLoss,
  reasonSearch,
  fromDate,
  toDate,
  coverImages,
}: {
  defects: any[];
  pagination: { page: number; totalPages: number; total: number };
  totalCostLoss: number;
  reasonSearch?: string;
  fromDate?: string;
  toDate?: string;
  coverImages: Record<string, { url: string; altText: string | null }>;
}) {
  const { t } = useTranslation();

  const exportData = defects.map((d: any) => ({
    Mahsulot: d.products?.name_i18n?.uz,
    SKU: d.products?.sku,
    Miqdor: d.quantity,
    Sabab: d.reason ?? '',
    'Yo\'qotilgan summa': Number(d.cost_loss),
    'Kim topdi': d.profiles?.full_name ?? '',
    Sana: d.created_at,
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('defects_title')}</h1>
          <p className="text-sm text-warm-gray">
            {pagination.total} {t('records_word')} — {t('page_loss_label')}:{' '}
            <span className="font-data text-amber">{formatNumber(totalCostLoss)} {t('som')}</span>
          </p>
        </div>
        <Link href="/defects/new">
          <Button size="sm">+ {t('new_defect')}</Button>
        </Link>
      </div>

      <DateRangeFilter
        fromDate={fromDate}
        toDate={toDate}
        extraFields={
          <div>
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
          <ExportButtons filename="brak" data={exportData} />
        </div>
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('product')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('quantity')}</th>
                <th className="px-4 py-3 font-medium">{t('reason')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('lost_amount')}</th>
                <th className="px-4 py-3 font-medium">{t('found_by_col')}</th>
                <th className="px-4 py-3 font-medium">{t('date_col')}</th>
              </tr>
            </thead>
            <tbody>
              {defects.map((d: any) => {
                const cover = coverImages[d.product_id];
                return (
                  <tr key={d.id} className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30">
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
                        <div>
                          <Link href={`/defects/${d.id}`} className="font-medium hover:text-rose hover:underline">
                            {d.products?.name_i18n?.uz}
                          </Link>
                          <p className="font-data text-xs text-warm-gray">{d.products?.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-data">{d.quantity}</td>
                    <td className="px-4 py-3 text-warm-gray">{d.reason ?? '—'}</td>
                    <td className="px-4 py-3 text-right font-data text-amber">
                      {formatNumber(Number(d.cost_loss))}
                    </td>
                    <td className="px-4 py-3 text-warm-gray">{d.profiles?.full_name ?? '—'}</td>
                    <td className="px-4 py-3 text-warm-gray">{formatDate(d.created_at)}</td>
                  </tr>
                );
              })}
              {defects.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-warm-gray">
                    {t('defect_not_found')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot,
            miqdor va yo'qotilgan summa bilan qator. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {defects.map((d: any) => {
            const cover = coverImages[d.product_id];
            return (
              <li key={d.id}>
                <Link
                  href={`/defects/${d.id}`}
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
                    <p className="min-w-0 truncate text-sm font-semibold text-ink">{d.products?.name_i18n?.uz}</p>
                    <p className="mt-0.5 font-data text-xs text-warm-gray">{d.products?.sku}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="text-warm-gray">{d.quantity} {t('unit_pieces')}</span>
                      <span className="font-data text-amber">{formatNumber(Number(d.cost_loss))}</span>
                      <span className="text-warm-gray">{formatDate(d.created_at)}</span>
                    </div>
                    {d.reason && <p className="mt-0.5 truncate text-xs text-warm-gray">{d.reason}</p>}
                  </div>
                </Link>
              </li>
            );
          })}
          {defects.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-warm-gray">{t('defect_not_found')}</li>
          )}
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
