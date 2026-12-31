'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatDate } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function WarehouseMovementsReportBody({
  data,
  exportData,
  pagination,
  fromDate,
  toDate,
  movementType,
}: {
  data: any[];
  exportData: Record<string, unknown>[];
  pagination: { page: number; totalPages: number; total: number };
  fromDate?: string;
  toDate?: string;
  movementType?: string;
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('warehouse_movements_title')}</h1>
        <ExportButtons filename="ombor-harakatlari" data={exportData} />
      </div>

      <DateRangeFilter
        fromDate={fromDate}
        toDate={toDate}
        extraFields={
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
        }
      />

      <Card className="overflow-hidden">
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[600px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('product')}</th>
                <th className="px-4 py-3 font-medium">{t('movement_type')}</th>
                <th className="px-4 py-3 font-medium">{t('reason')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('quantity')}</th>
                <th className="px-4 py-3 font-medium">{t('date_col')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((m: any) => (
                <tr key={m.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-3">{m.products?.name_i18n?.uz}</td>
                  <td className="px-4 py-3">
                    <Badge tone={m.type === 'kirim' ? 'positive' : 'warning'}>
                      {m.type === 'kirim' ? t('incoming') : t('outgoing')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-warm-gray">{m.reason}</td>
                  <td className="px-4 py-3 text-right font-data">{m.quantity}</td>
                  <td className="px-4 py-3 text-warm-gray">
                    {formatDate(m.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {data.map((m: any) => (
            <li key={m.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-semibold text-ink">{m.products?.name_i18n?.uz}</p>
                <Badge tone={m.type === 'kirim' ? 'positive' : 'warning'}>
                  {m.type === 'kirim' ? t('incoming') : t('outgoing')}
                </Badge>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                <span className="font-data">{m.quantity} {t('unit_pieces')}</span>
                <span>{m.reason}</span>
                <span>{formatDate(m.created_at)}</span>
              </div>
            </li>
          ))}
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
