'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ImageOff } from 'lucide-react';
import { recordInventoryCountItemAction, closeInventoryCountAction } from '@/lib/actions/warehouse';
import { useTranslation } from '@/lib/i18n/language-context';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TableScroll } from '@/components/ui/table-scroll';
import { ExportButtons } from '@/components/reports/export-buttons';
import { formatNumber } from '@/lib/utils/format';
import { matchesTokens, searchTokens } from '@/lib/search';

export function InventoryCountDetailBody({
  count,
  items: initialItems,
  coverImages,
}: {
  count: any;
  items: any[];
  coverImages: Record<string, { url: string; altText: string | null }>;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [items, setItems] = useState(initialItems);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const isOpen = count.status === 'open';

  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return items;
    const tk = searchTokens(searchTerm);
    return items.filter((i: any) => matchesTokens(tk, i.products?.name_i18n?.uz, i.products?.sku, i.products?.barcode));
  }, [items, searchTerm]);

  const exportData = items.map((i: any) => ({
    Mahsulot: i.products?.name_i18n?.uz,
    SKU: i.products?.sku,
    Kutilgan: Number(i.expected_quantity),
    Sanalgan: i.counted_quantity !== null ? Number(i.counted_quantity) : '',
    Farq: i.difference !== null ? Number(i.difference) : '',
  }));

  async function handleRecord(productId: string, itemId: string) {
    const raw = drafts[itemId];
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty < 0) return;

    setError(null);
    try {
      await recordInventoryCountItemAction({ countId: count.id, productId, countedQuantity: qty });
      setItems((prev) =>
        prev.map((i) =>
          i.id === itemId ? { ...i, counted_quantity: qty, difference: qty - Number(i.expected_quantity) } : i
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    }
  }

  async function handleClose() {
    if (!await confirmDialog(t('confirm_close_count'))) return;
    setError(null);
    setIsPending(true);
    try {
      await closeInventoryCountAction(count.id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('count_detail_title')}</h1>
          <p className="text-sm text-warm-gray">
            {count.warehouses?.name} · {t('started_by')}: {count.started_profile?.full_name ?? '—'}
          </p>
        </div>
        <Badge tone={isOpen ? 'warning' : 'positive'}>
          {isOpen ? t('count_status_open') : t('count_status_closed')}
        </Badge>
      </div>

      {!isOpen && <p className="rounded bg-sage-soft px-3 py-2 text-sm text-sage">{t('count_closed_note')}</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t('products_label')}</CardTitle>
          <ExportButtons filename="inventarizatsiya" data={exportData} />
        </CardHeader>
        <div className="px-4 pb-3">
          <div className="relative max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('search')}
              className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5 pl-8 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
          </div>
        </div>
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-2 font-medium">{t('product')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('expected_col')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('counted_col')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('diff_col')}</th>
                {isOpen && <th className="px-4 py-2" />}
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item: any) => {
                const cover = coverImages[item.product_id];
                return (
                  <tr key={item.id} className="border-b border-ink/5 last:border-0">
                    <td className="px-4 py-2">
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
                          <p>{item.products?.name_i18n?.uz}</p>
                          <p className="font-data text-xs text-warm-gray">{item.products?.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right font-data">{formatNumber(Number(item.expected_quantity))}</td>
                    <td className="px-4 py-2 text-right font-data">
                      {item.counted_quantity ?? <span className="text-warm-gray">{t('not_counted_yet')}</span>}
                    </td>
                    <td className="px-4 py-2 text-right font-data">
                      {item.difference !== null ? (
                        <span className={Number(item.difference) === 0 ? 'text-sage' : 'text-amber'}>
                          {item.difference > 0 ? '+' : ''}
                          {item.difference}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    {isOpen && (
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-1">
                          <input
                            type="number"
                            min={0}
                            value={drafts[item.id] ?? ''}
                            onChange={(e) => setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            placeholder={t('enter_count_placeholder')}
                            className="w-24 rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                          />
                          <Button size="sm" variant="secondary" onClick={() => handleRecord(item.product_id, item.id)}>
                            {t('record_button')}
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot,
            kutilgan/sanalgan/farq va (ochiq bo'lsa) kiritish maydoni. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {filteredItems.map((item: any) => {
            const cover = coverImages[item.product_id];
            return (
              <li key={item.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-ink/5">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover.url} alt={cover.altText ?? ''} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-warm-gray">
                        <ImageOff size={14} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="min-w-0 truncate text-sm font-medium text-ink">{item.products?.name_i18n?.uz}</p>
                    <p className="font-data text-xs text-warm-gray">{item.products?.sku}</p>
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                  <span className="font-data">{t('expected_col')}: {formatNumber(Number(item.expected_quantity))}</span>
                  <span className="font-data">
                    {t('counted_col')}: {item.counted_quantity ?? t('not_counted_yet')}
                  </span>
                  {item.difference !== null && (
                    <span className={`font-data ${Number(item.difference) === 0 ? 'text-sage' : 'text-amber'}`}>
                      {item.difference > 0 ? '+' : ''}
                      {item.difference}
                    </span>
                  )}
                </div>
                {isOpen && (
                  <div className="mt-2 flex gap-2">
                    <input
                      type="number"
                      min={0}
                      value={drafts[item.id] ?? ''}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      placeholder={t('enter_count_placeholder')}
                      className="w-24 rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                    />
                    <Button size="sm" variant="secondary" onClick={() => handleRecord(item.product_id, item.id)}>
                      {t('record_button')}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {isOpen && (
        <Button variant="danger" onClick={handleClose} disabled={isPending}>
          {t('close_count_button')}
        </Button>
      )}
    </div>
  );
}
