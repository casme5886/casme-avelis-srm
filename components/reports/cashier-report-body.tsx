'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDateTime } from '@/lib/utils/format';

export function CashierReportBody({
  data,
  exportData,
  pagination,
  fromDate,
  toDate,
}: {
  data: any[];
  exportData: Record<string, unknown>[];
  pagination: { page: number; totalPages: number; total: number };
  fromDate?: string;
  toDate?: string;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-medium">{t('cashier_report_title')}</h1>
        <ExportButtons filename="kassir-hisoboti" data={exportData} />
      </div>

      <DateRangeFilter fromDate={fromDate} toDate={toDate} />

      <Card className="overflow-hidden">
        <TableScroll>
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('cashier_col')}</th>
                <th className="px-4 py-3 font-medium">{t('till_col')}</th>
                <th className="px-4 py-3 font-medium">{t('started_at_col')}</th>
                <th className="px-4 py-3 font-medium">{t('closed_at_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('opening_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('closing_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('expected_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('difference_col')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((s: any) => (
                <tr key={s.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-3">{s.profiles?.full_name}</td>
                  <td className="px-4 py-3 text-warm-gray">{s.tills?.name}</td>
                  <td className="px-4 py-3 font-data text-warm-gray">{formatDateTime(s.started_at)}</td>
                  <td className="px-4 py-3 font-data text-warm-gray">{formatDateTime(s.ended_at)}</td>
                  <td className="px-4 py-3 text-right font-data">{formatNumber(Number(s.opening_cash))}</td>
                  <td className="px-4 py-3 text-right font-data">{formatNumber(Number(s.closing_cash))}</td>
                  <td className="px-4 py-3 text-right font-data text-warm-gray">
                    {formatNumber(Number(s.expected_cash))}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Badge tone={Number(s.cash_difference) === 0 ? 'positive' : 'warning'} className="font-data">
                      {formatNumber(Number(s.cash_difference))}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
