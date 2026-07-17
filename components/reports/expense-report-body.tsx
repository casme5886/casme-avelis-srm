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
        <h1 className="font-display text-2xl font-medium">{t('expenses_report_title')}</h1>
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
            <label className="mb-1 block text-xs text-warm-gray">{t('category_filter_label')}</label>
            <select
              name="categoryId"
              defaultValue={categoryFilter ?? ''}
              className="rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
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
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
