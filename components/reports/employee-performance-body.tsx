'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { ReportBarChart } from '@/components/reports/report-chart';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function EmployeePerformanceBody({
  employees,
  chartData,
  exportData,
  pagination,
  fromDate,
  toDate,
}: {
  employees: any[];
  chartData: any[];
  exportData: Record<string, unknown>[];
  pagination: { page: number; totalPages: number; total: number };
  fromDate?: string;
  toDate?: string;
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('employee_performance_title')}</h1>
        <ExportButtons filename="xodimlar-samaradorligi" data={exportData} />
      </div>

      <DateRangeFilter fromDate={fromDate} toDate={toDate} />

      <Card>
        <CardHeader>
          <CardTitle>{t('sales_ranking_top10')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ReportBarChart data={chartData} xKey="name" yKey="sales" />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[480px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('employee_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('orders_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('total_sales_col')}</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e: any) => (
                <tr key={e.employeeId} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-3 font-medium">{e.name}</td>
                  <td className="px-4 py-3 text-right font-data">{e.orderCount}</td>
                  <td className="px-4 py-3 text-right font-data">{formatNumber(e.totalSales)}</td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-warm-gray">
                    {t('no_data')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {employees.map((e: any) => (
            <li key={e.employeeId} className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="min-w-0 truncate text-sm font-semibold text-ink">{e.name}</p>
                <p className="text-xs text-warm-gray">{e.orderCount} {t('orders_col')}</p>
              </div>
              <span className="font-data text-sm font-medium text-ink">{formatNumber(e.totalSales)}</span>
            </li>
          ))}
          {employees.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-warm-gray">{t('no_data')}</li>
          )}
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
