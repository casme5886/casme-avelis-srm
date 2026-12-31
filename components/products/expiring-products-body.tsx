'use client';

import { useRouter } from 'next/navigation';
import { ImageOff } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate } from '@/lib/utils/format';

export function ExpiringProductsBody({
  batches,
  threshold,
  coverImages,
}: {
  batches: any[];
  threshold: number;
  coverImages: Record<string, { url: string; altText: string | null }>;
}) {
  const { t } = useTranslation();
  const router = useRouter();

  function daysLeft(expirationDate: string) {
    const diffMs = new Date(expirationDate).getTime() - Date.now();
    return Math.ceil(diffMs / 86400000);
  }

  const exportData = batches.map((b: any) => {
    const days = daysLeft(b.expiration_date);
    return {
      Mahsulot: b.products?.name_i18n?.uz,
      SKU: b.products?.sku,
      'Lot raqami': b.lot_number ?? '',
      'Partiya raqami': b.batch_number ?? '',
      'Qolgan miqdor': Number(b.remaining_quantity),
      Ombor: b.warehouses?.name ?? '',
      'Muddat sanasi': b.expiration_date,
      'Qolgan kun': days,
    };
  });

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('expiring_products_title')}</h1>
          <p className="text-sm text-warm-gray">
            {batches.length} {t('records_word')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-warm-gray">{t('threshold_days_label')}</label>
          <select
            value={threshold}
            onChange={(e) => router.push(`?days=${e.target.value}`)}
            className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            <option value={30}>30</option>
            <option value={60}>60</option>
            <option value={90}>90</option>
            <option value={180}>180</option>
          </select>
          <ExportButtons filename="muddati-yaqin-mahsulotlar" data={exportData} />
        </div>
      </div>

      <Card className="overflow-hidden">
        {batches.length === 0 ? (
          <EmptyState title={t('no_expiring_products')} description="" />
        ) : (
          <div className="hidden md:block">
          <TableScroll>
            <table className="w-full min-w-[820px] text-sm">
              <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
                <tr>
                  <th className="px-4 py-3 font-medium">{t('product')}</th>
                  <th className="px-4 py-3 font-medium">{t('lot_number')}</th>
                  <th className="px-4 py-3 font-medium">{t('batch_number')}</th>
                  <th className="px-4 py-3 text-right font-medium">{t('quantity')}</th>
                  <th className="px-4 py-3 font-medium">{t('warehouse')}</th>
                  <th className="px-4 py-3 font-medium">{t('expiration_date')}</th>
                  <th className="px-4 py-3 text-right font-medium">{t('days_remaining_col')}</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b: any) => {
                  const cover = coverImages[b.product_id];
                  const days = daysLeft(b.expiration_date);
                  const isExpired = days < 0;
                  const isUrgent = days >= 0 && days <= 7;
                  return (
                    <tr key={b.id} className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-ink/5">
                            {cover ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={cover.url} alt={cover.altText ?? ''} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-warm-gray">
                                <ImageOff size={13} />
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-ink">{b.products?.name_i18n?.uz}</p>
                            <p className="font-data text-xs text-warm-gray">{b.products?.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-data text-warm-gray">{b.lot_number ?? '—'}</td>
                      <td className="px-4 py-3 font-data text-warm-gray">{b.batch_number ?? '—'}</td>
                      <td className="px-4 py-3 text-right font-data">{formatNumber(Number(b.remaining_quantity))}</td>
                      <td className="px-4 py-3 text-warm-gray">{b.warehouses?.name ?? '—'}</td>
                      <td className="px-4 py-3 font-data text-warm-gray">{formatDate(b.expiration_date)}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge tone={isExpired ? 'warning' : isUrgent ? 'warning' : 'neutral'}>
                          {isExpired ? t('already_expired') : `${days} ${t('days_unit')}`}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
          </div>
        )}

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot,
            muddat sanasi va qolgan kun bilan qator. */}
        {batches.length > 0 && (
          <ul className="divide-y divide-ink/5 md:hidden">
            {batches.map((b: any) => {
              const cover = coverImages[b.product_id];
              const days = daysLeft(b.expiration_date);
              const isExpired = days < 0;
              const isUrgent = days >= 0 && days <= 7;
              return (
                <li key={b.id} className="flex items-start gap-3 px-4 py-3">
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
                      <p className="min-w-0 truncate text-sm font-semibold text-ink">{b.products?.name_i18n?.uz}</p>
                      <Badge tone={isExpired ? 'warning' : isUrgent ? 'warning' : 'neutral'}>
                        {isExpired ? t('already_expired') : `${days} ${t('days_unit')}`}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-data text-xs text-warm-gray">{b.products?.sku}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                      <span>{formatNumber(Number(b.remaining_quantity))} {t('unit_pieces')}</span>
                      <span>{formatDate(b.expiration_date)}</span>
                      {b.warehouses?.name && <span>{b.warehouses.name}</span>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
