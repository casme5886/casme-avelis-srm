'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserCog, UserCheck, UserX, Plus, Search, ArrowUpDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { calculateMonthlyPayrollAction } from '@/lib/actions/employees';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatNumber, formatDateTime } from '@/lib/utils/format';

const ROLE_KEY: Record<string, TranslationKey> = {
  admin: 'role_admin',
  menejer: 'role_menejer',
  omborchi: 'role_omborchi',
  kassir: 'role_kassir',
  operator: 'role_operator',
};

export function EmployeesPageBody({
  employees,
  pagination,
  activeCount,
  inactiveCount,
  searchTerm,
  roleFilter,
  monthSalesMap,
  lastCalculatedMap,
  sortBy,
  sortDir,
}: {
  employees: any[];
  pagination: { page: number; totalPages: number; total: number };
  activeCount: number;
  inactiveCount: number;
  searchTerm?: string;
  roleFilter?: string;
  monthSalesMap: Record<string, number>;
  lastCalculatedMap: Record<string, string>;
  sortBy?: string;
  sortDir?: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showToast } = useToast();
  const [isCalculating, setIsCalculating] = useState(false);

  async function handleCalculatePayroll() {
    if (!await confirmDialog(t('confirm_calculate_payroll'))) return;
    setIsCalculating(true);
    try {
      const now = new Date();
      const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
      const result = await calculateMonthlyPayrollAction({ periodStart, periodEnd });
      showToast(`${result.inserted} ${t('payroll_calculated_success')}`, 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setIsCalculating(false);
    }
  }

  function sortLink(key: 'name' | 'role') {
    const params = new URLSearchParams(window.location.search);
    const nextDir = sortBy === key && sortDir !== 'desc' ? 'desc' : 'asc';
    params.set('sortBy', key);
    params.set('sortDir', nextDir);
    router.push(`?${params.toString()}`);
  }

  const exportData = employees.map((e: any) => ({
    Ism: e.full_name,
    Rol: ROLE_KEY[e.role] ? t(ROLE_KEY[e.role]) : e.role,
    Filial: e.branches?.name ?? '',
    Kassa: e.tills?.name ?? '',
    Telefon: e.phone ?? '',
    'KPI %': Number(e.commission_percent ?? 0),
    Maosh: Number(e.monthly_salary ?? 0),
    'Bu oylik savdo': monthSalesMap[e.id] ?? 0,
    'Oxirgi hisoblangan': lastCalculatedMap[e.id] ?? '',
    Holat: e.is_active ? 'Faol' : 'Nofaol',
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">{t('employees_title')}</h1>
          <p className="text-sm text-warm-gray">{t('employees_subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={handleCalculatePayroll} disabled={isCalculating}>
            {isCalculating ? t('calculating_payroll') : t('calculate_payroll_button')}
          </Button>
          <Link href="/employees/new">
            <Button>
              <Plus size={16} className="mr-1.5" />
              {t('new_employee')}
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label={t('total_employees')} value={pagination.total} suffix={t('unit_pieces')} tone="rose" icon={<UserCog size={20} />} />
        <KpiCard label={t('active')} value={activeCount} suffix={t('unit_pieces')} tone="sage" icon={<UserCheck size={20} />} />
        <KpiCard label={t('inactive')} value={inactiveCount} suffix={t('unit_pieces')} tone="amber" icon={<UserX size={20} />} />
      </div>

      <form className="flex flex-wrap gap-3">
        <div className="relative max-w-sm flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            name="q"
            defaultValue={searchTerm}
            placeholder={t('search_by_name_phone')}
            className="w-full rounded-lg border border-ink/10 bg-surface py-2.5 pl-9 pr-3 text-sm outline-none focus:border-rose"
          />
        </div>
        <select
          name="role"
          defaultValue={roleFilter ?? ''}
          className="rounded-lg border border-ink/10 bg-surface px-3 py-2.5 text-sm outline-none focus:border-rose"
        >
          <option value="">{t('all_roles')}</option>
          {(Object.keys(ROLE_KEY) as (keyof typeof ROLE_KEY)[]).map((value) => (
            <option key={value} value={value}>
              {t(ROLE_KEY[value])}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary">
          {t('filter_button')}
        </Button>
      </form>

      <Card className="overflow-hidden">
        {employees.length === 0 ? (
          <EmptyState title={t('employee_not_found')} description={t('try_different_search')} />
        ) : (
          <>
            <div className="flex justify-end border-b border-ink/10 px-4 py-2">
              <ExportButtons filename="xodimlar" data={exportData} />
            </div>
            <div className="hidden md:block">
            <TableScroll>
              <table className="w-full min-w-[920px] text-sm">
                <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
                  <tr>
                    <th className="px-4 py-3 font-medium">
                      <button onClick={() => sortLink('name')} className="flex items-center gap-1 hover:text-ink">
                        {t('name')}
                        <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">
                      <button onClick={() => sortLink('role')} className="flex items-center gap-1 hover:text-ink">
                        {t('role')}
                        <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">{t('branch_till_col')}</th>
                    <th className="px-4 py-3 font-medium">{t('phone')}</th>
                    <th className="px-4 py-3 text-right font-medium">{t('kpi_percent_col')}</th>
                    <th className="px-4 py-3 text-right font-medium">{t('salary_col')}</th>
                    <th className="px-4 py-3 text-right font-medium">{t('month_sales')}</th>
                    <th className="px-4 py-3 font-medium">{t('last_calculated_col')}</th>
                    <th className="px-4 py-3 font-medium">{t('status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e: any) => (
                    <tr key={e.id} className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30">
                      <td className="px-4 py-3">
                        <Link href={`/employees/${e.id}`} className="font-medium text-ink hover:text-rose hover:underline">
                          {e.full_name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone="accent" className="capitalize">
                          {ROLE_KEY[e.role] ? t(ROLE_KEY[e.role]) : e.role}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-warm-gray">
                        {e.branches?.name ?? '—'} {e.tills?.name ? `/ ${e.tills.name}` : ''}
                      </td>
                      <td className="px-4 py-3 font-data text-warm-gray">{e.phone ?? '—'}</td>
                      <td className="px-4 py-3 text-right font-data">
                        {Number(e.commission_percent) > 0 ? `${e.commission_percent}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-data text-warm-gray">
                        {Number(e.monthly_salary) > 0 ? formatNumber(Number(e.monthly_salary)) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-data">
                        {formatNumber(monthSalesMap[e.id] ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-warm-gray">
                        {lastCalculatedMap[e.id] ? formatDateTime(lastCalculatedMap[e.id]) : t('never_calculated')}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={e.is_active ? 'positive' : 'neutral'}>{e.is_active ? t('active') : t('inactive')}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            </div>

            {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga ism, rol,
                telefon va asosiy ko'rsatkichlar bilan qator. */}
            <ul className="divide-y divide-ink/5 md:hidden">
              {employees.map((e: any) => (
                <li key={e.id}>
                  <Link
                    href={`/employees/${e.id}`}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors active:bg-rose-soft/30"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink/5 text-warm-gray">
                      <UserCog size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-ink">{e.full_name}</p>
                        <Badge tone={e.is_active ? 'positive' : 'neutral'}>
                          {e.is_active ? t('active') : t('inactive')}
                        </Badge>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <Badge tone="accent" className="capitalize">
                          {ROLE_KEY[e.role] ? t(ROLE_KEY[e.role]) : e.role}
                        </Badge>
                        <span className="font-data text-xs text-warm-gray">{e.phone ?? '—'}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {e.branches?.name && <span className="text-warm-gray">{e.branches.name}</span>}
                        {Number(e.monthly_salary) > 0 && (
                          <span className="font-data text-warm-gray">
                            {t('salary_col')}: {formatNumber(Number(e.monthly_salary))}
                          </span>
                        )}
                        <span className="font-data text-warm-gray">
                          {t('month_sales')}: {formatNumber(monthSalesMap[e.id] ?? 0)}
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
