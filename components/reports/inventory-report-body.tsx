'use client';

import { usePerms } from '@/lib/auth/perms-context';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ImageOff, ArrowUpDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';

export function InventoryReportBody({
  data,
  exportData,
  totalValuation,
  pagination,
  lowStockOnly,
  categories,
  brands,
  categoryFilter,
  brandFilter,
  sortBy,
  sortDir,
  coverImages,
}: {
  data: any[];
  exportData: Record<string, unknown>[];
  totalValuation: number;
  pagination: { page: number; totalPages: number; total: number };
  lowStockOnly: boolean;
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  categoryFilter?: string;
  brandFilter?: string;
  sortBy?: string;
  sortDir?: string;
  coverImages: Record<string, { url: string; altText: string | null }>;
}) {
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();
  const router = useRouter();

  function sortLink(key: 'name' | 'quantity') {
    const params = new URLSearchParams(window.location.search);
    const nextDir = sortBy === key && sortDir !== 'desc' ? 'desc' : 'asc';
    params.set('sortBy', key);
    params.set('sortDir', nextDir);
    router.push(`?${params.toString()}`);
  }

  function setFilterParam(key: string, value: string) {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`?${params.toString()}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('warehouse_stock_title')}</h1>
{canSeeCost && (<p className="text-sm text-warm-gray">
            {t('total_valuation_cost')}:{' '}
            <span className="font-data font-medium">{formatNumber(totalValuation)} {t('som')}</span>
          </p>)}
        </div>
        <ExportButtons filename="ombor-hisoboti" data={exportData} />
      </div>

      <div className="flex flex-wrap items-center gap-3 print:hidden">
        {categories.length > 0 && (
          <select
            value={categoryFilter ?? ''}
            onChange={(e) => setFilterParam('categoryId', e.target.value)}
            className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            <option value="">{t('all_categories_filter')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        {brands.length > 0 && (
          <select
            value={brandFilter ?? ''}
            onChange={(e) => setFilterParam('brandId', e.target.value)}
            className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            <option value="">{t('all_brands_filter')}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <Link href={lowStockOnly ? '/reports/inventory' : '/reports/inventory?lowStockOnly=1'}>
          <Button size="sm" variant="secondary">
            {lowStockOnly ? t('show_all') : t('show_low_stock_only')}
          </Button>
        </Link>
      </div>

      <Card className="overflow-hidden">
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">
                  <button onClick={() => sortLink('name')} className="flex items-center gap-1 hover:text-ink">
                    {t('product')}
                    <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button onClick={() => sortLink('quantity')} className="ml-auto flex items-center gap-1 hover:text-ink">
                    {t('total')}
                    <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">{t('available')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('minimum')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('value_col')}</th>
                <th className="px-4 py-3 font-medium">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row: any) => {
                const isLow = row.total_quantity <= row.min_quantity;
                const cover = coverImages[row.product_id];
                return (
                  <tr key={`${row.product_id}-${row.warehouse_id}`} className="border-b border-ink/5 last:border-0">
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
                          <p className="font-medium">{row.products?.name_i18n?.uz}</p>
                          <p className="font-data text-xs text-warm-gray">{row.products?.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-data">{row.total_quantity}</td>
                    <td className="px-4 py-3 text-right font-data">{row.available_quantity}</td>
                    <td className="px-4 py-3 text-right font-data text-warm-gray">{row.min_quantity}</td>
                    <td className="px-4 py-3 text-right font-data">
                      {canSeeCost ? formatNumber(Number(row.total_quantity) * Number(row.products?.cost_price ?? 0)) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={isLow ? 'warning' : 'positive'}>{isLow ? t('low') : t('sufficient')}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot,
            qoldiq va holat bilan qator. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {data.map((row: any) => {
            const isLow = row.total_quantity <= row.min_quantity;
            const cover = coverImages[row.product_id];
            return (
              <li key={`${row.product_id}-${row.warehouse_id}`} className="flex items-start gap-3 px-4 py-3">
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
                    <p className="min-w-0 truncate text-sm font-semibold text-ink">{row.products?.name_i18n?.uz}</p>
                    <Badge tone={isLow ? 'warning' : 'positive'}>{isLow ? t('low') : t('sufficient')}</Badge>
                  </div>
                  <p className="mt-0.5 font-data text-xs text-warm-gray">{row.products?.sku}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                    <span className="font-data">{t('available')}: {row.available_quantity}</span>
                    <span className="font-data">{t('total')}: {row.total_quantity}</span>
                    <span className="font-data">
                      {canSeeCost ? formatNumber(Number(row.total_quantity) * Number(row.products?.cost_price ?? 0)) : '—'}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
