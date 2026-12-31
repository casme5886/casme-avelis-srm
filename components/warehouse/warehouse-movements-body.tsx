'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { Search, ImageOff } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatDateTime, formatNumber } from '@/lib/utils/format';

const TYPE_TONE: Record<string, 'positive' | 'warning' | 'accent'> = {
  kirim: 'positive',
  chiqim: 'warning',
  transfer_out: 'accent',
  transfer_in: 'accent',
};

const TYPE_KEY: Record<string, TranslationKey> = {
  kirim: 'incoming',
  chiqim: 'outgoing',
  transfer_out: 'transfer_out',
  transfer_in: 'transfer_in',
};

const REASON_KEY: Record<string, TranslationKey> = {
  yetkazib_beruvchidan: 'reason_supplier',
  sotuv: 'reason_sale',
  qaytarish: 'reason_return',
  brak: 'reason_defect',
  inventarizatsiya: 'reason_inventory',
  transfer: 'reason_transfer',
  boshqa: 'reason_other',
};

export function WarehouseMovementsBody({
  movements,
  pagination,
  fromDate,
  toDate,
  movementType,
  warehouseId,
  searchTerm,
  warehouses,
  coverImages,
}: {
  movements: any[];
  pagination: { page: number; totalPages: number; total: number };
  fromDate?: string;
  toDate?: string;
  movementType?: string;
  warehouseId?: string;
  searchTerm?: string;
  warehouses: { id: string; name: string }[];
  coverImages: Record<string, { url: string; altText: string | null }>;
}) {
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();

  const exportData = movements.map((m: any) => ({
    Sana: m.created_at,
    Mahsulot: m.products?.name_i18n?.uz,
    SKU: m.products?.sku,
    Ombor: m.warehouses?.name ?? '',
    Turi: TYPE_KEY[m.type] ? t(TYPE_KEY[m.type]) : m.type,
    Sabab: REASON_KEY[m.reason] ? t(REASON_KEY[m.reason]) : m.reason,
    Miqdor: m.quantity,
    Kim: m.profiles?.full_name ?? '',
    Qiymat: canSeeCost ? Number(m.quantity) * Number(m.stock_batches?.cost_price ?? m.products?.cost_price ?? 0) : '',
    Izoh: m.note ?? '',
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('movements_title')}</h1>
          <p className="text-sm text-warm-gray">{t('movements_subtitle')}</p>
        </div>
        <ExportButtons filename="kirim-chiqim" data={exportData} />
      </div>

      <DateRangeFilter
        fromDate={fromDate}
        toDate={toDate}
        extraFields={
          <>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('search')}</label>
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-warm-gray" />
                <input
                  type="search"
                  name="q"
                  defaultValue={searchTerm ?? ''}
                  placeholder={t('search')}
                  className="rounded-xl border border-transparent bg-ink/[0.06] py-2.5 pl-8 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('movement_type')}</label>
              <select
                name="type"
                defaultValue={movementType ?? ''}
                className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
              >
                <option value="">{t('all')}</option>
                <option value="kirim">{t('incoming')}</option>
                <option value="chiqim">{t('outgoing')}</option>
              </select>
            </div>
            {warehouses.length > 1 && (
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('warehouse')}</label>
                <select
                  name="warehouseId"
                  defaultValue={warehouseId ?? ''}
                  className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                >
                  <option value="">{t('all')}</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        }
      />

      <Card className="overflow-hidden">
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[880px] text-sm">
            <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('date_col')}</th>
                <th className="px-4 py-3 font-medium">{t('product')}</th>
                <th className="px-4 py-3 font-medium">{t('warehouse')}</th>
                <th className="px-4 py-3 font-medium">{t('movement_type')}</th>
                <th className="px-4 py-3 font-medium">{t('reason')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('quantity')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('value_col')}</th>
                <th className="px-4 py-3 font-medium">{t('performed_by')}</th>
                <th className="px-4 py-3 font-medium">{t('note_col')}</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m: any) => {
                const cover = coverImages[m.product_id];
                const unitCost = Number(m.stock_batches?.cost_price ?? m.products?.cost_price ?? 0);
                const rowValue = Number(m.quantity) * unitCost;
                return (
                  <tr key={m.id} className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30">
                    <td className="px-4 py-3 text-warm-gray">{formatDateTime(m.created_at)}</td>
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
                          <p className="font-medium text-ink">{m.products?.name_i18n?.uz}</p>
                          <p className="font-data text-xs text-warm-gray">{m.products?.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-warm-gray">{m.warehouses?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={TYPE_TONE[m.type] ?? 'accent'}>
                        {TYPE_KEY[m.type] ? t(TYPE_KEY[m.type]) : m.type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-warm-gray">
                      {REASON_KEY[m.reason] ? t(REASON_KEY[m.reason]) : m.reason}
                    </td>
                    <td className="px-4 py-3 text-right font-data">{formatNumber(m.quantity)}</td>
                    <td className="px-4 py-3 text-right font-data">{canSeeCost ? formatNumber(rowValue) : '—'}</td>
                    <td className="px-4 py-3 text-warm-gray">{m.profiles?.full_name ?? '—'}</td>
                    <td className="px-4 py-3 text-warm-gray">{m.note ?? '—'}</td>
                  </tr>
                );
              })}
              {movements.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-warm-gray">
                    {t('no_data')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot, turi
            va miqdor bilan qator. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {movements.map((m: any) => {
            const cover = coverImages[m.product_id];
            const unitCost = Number(m.stock_batches?.cost_price ?? m.products?.cost_price ?? 0);
            const rowValue = Number(m.quantity) * unitCost;
            return (
              <li key={m.id} className="flex items-start gap-3 px-4 py-3">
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
                    <p className="min-w-0 truncate text-sm font-semibold text-ink">{m.products?.name_i18n?.uz}</p>
                    <Badge tone={TYPE_TONE[m.type] ?? 'accent'}>
                      {TYPE_KEY[m.type] ? t(TYPE_KEY[m.type]) : m.type}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-data text-xs text-warm-gray">{m.products?.sku}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                    <span className="font-data">{formatNumber(m.quantity)}</span>
                    <span className="font-data">{canSeeCost ? formatNumber(rowValue) : '—'}</span>
                    <span>{formatDateTime(m.created_at)}</span>
                  </div>
                </div>
              </li>
            );
          })}
          {movements.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-warm-gray">{t('no_data')}</li>
          )}
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
