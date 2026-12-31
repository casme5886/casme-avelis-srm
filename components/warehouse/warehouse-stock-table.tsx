'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, ImageOff, ArrowUpDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';
import { matchesTokens, searchTokens } from '@/lib/search';

type StockRow = {
  product_id: string;
  warehouse_id: string;
  total_quantity: number;
  available_quantity: number;
  min_quantity: number;
  products: {
    sku: string;
    name_i18n: { uz?: string };
    cost_price: number;
    category_id: string | null;
    brand_id: string | null;
    categories: { name: string } | null;
    brands: { name: string } | null;
  } | null;
};

type SortKey = 'name' | 'quantity' | 'value';

export function WarehouseStockTable({
  stock,
  coverImages,
  categories,
  brands,
}: {
  stock: StockRow[];
  coverImages: Record<string, { url: string; altText: string | null }>;
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
}) {
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();
  const [searchTerm, setSearchTerm] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  const filtered = useMemo(() => {
    let result = stock;
    if (searchTerm.trim()) {
      const tk = searchTokens(searchTerm);
      result = result.filter((r) => matchesTokens(tk, r.products?.name_i18n?.uz, r.products?.sku, (r.products as any)?.barcode));
    }
    if (lowStockOnly) {
      result = result.filter((r) => r.total_quantity <= r.min_quantity);
    }
    if (categoryFilter) {
      result = result.filter((r) => r.products?.category_id === categoryFilter);
    }
    if (brandFilter) {
      result = result.filter((r) => r.products?.brand_id === brandFilter);
    }

    const sorted = [...result].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') {
        cmp = (a.products?.name_i18n?.uz ?? '').localeCompare(b.products?.name_i18n?.uz ?? '');
      } else if (sortKey === 'quantity') {
        cmp = a.total_quantity - b.total_quantity;
      } else {
        cmp = a.total_quantity * (a.products?.cost_price ?? 0) - b.total_quantity * (b.products?.cost_price ?? 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [stock, searchTerm, lowStockOnly, categoryFilter, brandFilter, sortKey, sortDir]);

  const totalValue = filtered.reduce((sum, r) => sum + r.total_quantity * (r.products?.cost_price ?? 0), 0);

  const exportData = filtered.map((r) => ({
    SKU: r.products?.sku,
    Nomi: r.products?.name_i18n?.uz,
    Kategoriya: r.products?.categories?.name ?? '',
    Brend: r.products?.brands?.name ?? '',
    Jami: r.total_quantity,
    Mavjud: r.available_quantity,
    Minimal: r.min_quantity,
    Qiymat: canSeeCost ? r.total_quantity * (r.products?.cost_price ?? 0) : '',
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('search')}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5.5 pl-9 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
        </div>

        {categories.length > 0 && (
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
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
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            <option value="">{t('all_brands_filter')}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}

        <label className="flex items-center gap-2 rounded-lg border border-ink/10 bg-surface px-4 py-2.5 text-sm">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="h-4 w-4 accent-rose"
          />
          {t('low_stock_only')}
        </label>

        <ExportButtons filename="ombor-qoldigi" data={exportData} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t('no_results')} description={t('try_different_search')} />
      ) : (
        <>
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">
                  <button onClick={() => toggleSort('name')} className="flex items-center gap-1 hover:text-ink">
                    {t('product')}
                    <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    onClick={() => toggleSort('quantity')}
                    className="ml-auto flex items-center gap-1 hover:text-ink"
                  >
                    {t('total')}
                    <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">{t('available')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('minimum')}</th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    onClick={() => toggleSort('value')}
                    className="ml-auto flex items-center gap-1 hover:text-ink"
                  >
                    {t('value_col')}
                    <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const isLow = row.total_quantity <= row.min_quantity;
                const cover = coverImages[row.product_id];
                const rowValue = row.total_quantity * (row.products?.cost_price ?? 0);
                return (
                  <tr
                    key={`${row.product_id}-${row.warehouse_id}`}
                    className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30"
                  >
                    <td className="px-4 py-2.5">
                      <Link href={`/products/${row.product_id}/edit`} className="group flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-ink/5">
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cover.url}
                              alt={cover.altText ?? ''}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-warm-gray">
                              <ImageOff size={14} />
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-ink group-hover:text-rose">
                            {row.products?.name_i18n?.uz}
                          </p>
                          <p className="font-data text-xs text-warm-gray">{row.products?.sku}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-right font-data">{formatNumber(row.total_quantity)}</td>
                    <td className="px-4 py-2.5 text-right font-data">{formatNumber(row.available_quantity)}</td>
                    <td className="px-4 py-2.5 text-right font-data text-warm-gray">
                      {formatNumber(row.min_quantity)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-data">{canSeeCost ? formatNumber(rowValue) : '—'}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={isLow ? 'warning' : 'positive'}>{isLow ? t('low') : t('sufficient')}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-ink/10 bg-porcelain font-medium">
                <td className="px-4 py-3" colSpan={4}>
                  {t('total_value_row')}
                </td>
                <td className="px-4 py-3 text-right font-data">{canSeeCost ? formatNumber(totalValue) : '—'}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot,
            qoldiq va qiymat bilan qator, oxirida jami qiymat. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {filtered.map((row) => {
            const isLow = row.total_quantity <= row.min_quantity;
            const cover = coverImages[row.product_id];
            const rowValue = row.total_quantity * (row.products?.cost_price ?? 0);
            return (
              <li key={`${row.product_id}-${row.warehouse_id}`}>
                <Link
                  href={`/products/${row.product_id}/edit`}
                  className="flex items-start gap-3 px-4 py-3 transition-colors active:bg-rose-soft/30"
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
                      <p className="min-w-0 truncate text-sm font-semibold text-ink">{row.products?.name_i18n?.uz}</p>
                      <Badge tone={isLow ? 'warning' : 'positive'}>{isLow ? t('low') : t('sufficient')}</Badge>
                    </div>
                    <p className="mt-0.5 font-data text-xs text-warm-gray">{row.products?.sku}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                      <span className="font-data">{t('available')}: {formatNumber(row.available_quantity)}</span>
                      <span className="font-data">{t('total')}: {formatNumber(row.total_quantity)}</span>
                      <span className="font-data">{canSeeCost ? formatNumber(rowValue) : '—'}</span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
          <li className="flex items-center justify-between gap-2 bg-porcelain px-4 py-3 font-medium">
            <span>{t('total_value_row')}</span>
            <span className="font-data">{canSeeCost ? formatNumber(totalValue) : '—'}</span>
          </li>
        </ul>
        </>
      )}
    </div>
  );
}
