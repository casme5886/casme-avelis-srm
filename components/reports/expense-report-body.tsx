'use client';

import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { DateRangeFilter } from '@/components/reports/date-range-filter';
import { ExportButtons } from '@/components/reports/export-buttons';
import { ReportBarChart } from '@/components/reports/report-chart';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';

export function ExpenseReportBody({
  data,
  chartData,
  exportData,
  pagination,
  fromDate,
  toDate,
  totalAmount,
  categories,
  categoryFilter,
}: {
  data: any[];
  chartData: any[];
  exportData: Record<string, unknown>[];
  pagination: { page: number; totalPages: number; total: number };
  fromDate?: string;
  toDate?: string;
  totalAmount: number;
  categories: { id: string; name: string }[];
  categoryFilter?: string;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('expenses_report_title')}</h1>
        <div className="flex gap-2">
          <ExportButtons filename="xarajatlar-hisoboti" data={exportData} />
          <Link href="/reports/expenses/new">
            <Button size="sm">
              <Plus size={15} className="mr-1.5" />
              {t('new_expense')}
            </Button>
          </Link>
        </div>
      </div>

      <DateRangeFilter
        fromDate={fromDate}
        toDate={toDate}
        extraFields={
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('category_filter_label')}</label>
            <select
              name="categoryId"
              defaultValue={categoryFilter ?? ''}
              className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            >
              <option value="">{t('all_categories_expense')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{t('by_category')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ReportBarChart data={chartData} xKey="category" yKey="amount" color="amber" />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('date_col')}</th>
                <th className="px-4 py-3 font-medium">{t('category')}</th>
                <th className="px-4 py-3 font-medium">{t('description_col')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('amount_col')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((e: any) => (
                <tr key={e.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-3 font-data text-warm-gray">{e.expense_date}</td>
                  <td className="px-4 py-3">{e.expense_categories?.name}</td>
                  <td className="px-4 py-3 text-warm-gray">{e.description ?? '—'}</td>
                  <td className="px-4 py-3 text-right font-data text-amber">
                    {formatNumber(Number(e.amount))}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-ink/10 bg-porcelain font-medium">
                <td className="px-4 py-3" colSpan={3}>
                  {t('total_expenses_label')}
                </td>
                <td className="px-4 py-3 text-right font-data text-amber">{formatNumber(totalAmount)}</td>
              </tr>
            </tfoot>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga sana, kategoriya
            va summa bilan qator, oxirida jami summa. */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {data.map((e: any) => (
            <li key={e.id} className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="min-w-0 truncate text-sm font-semibold text-ink">{e.expense_categories?.name}</p>
                <p className="mt-0.5 text-xs text-warm-gray">
                  {e.expense_date}
                  {e.description ? ` · ${e.description}` : ''}
                </p>
              </div>
              <span className="shrink-0 font-data text-sm font-medium text-amber">
                {formatNumber(Number(e.amount))}
              </span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-2 bg-porcelain px-4 py-3 font-medium">
            <span>{t('total_expenses_label')}</span>
            <span className="font-data text-amber">{formatNumber(totalAmount)}</span>
          </li>
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
