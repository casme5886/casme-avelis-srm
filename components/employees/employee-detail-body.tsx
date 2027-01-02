'use client';

import { Phone, Wallet } from 'lucide-react';
import { EmployeeBasicInfoForm } from '@/components/employees/employee-basic-info-form';
import { StaffPermissionsSection } from '@/components/employees/staff-permission-toggles';
import { EmployeeManagementPanel } from '@/components/employees/employee-management-panel';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate, formatDateTime } from '@/lib/utils/format';

export function EmployeeDetailBody({
  employee,
  branches,
  currentUserId,
  payrollHistory,
  monthSalesValue,
  useTills = true,
}: {
  employee: any;
  branches: any[];
  currentUserId: string;
  payrollHistory: any[];
  monthSalesValue?: number;
  useTills?: boolean;
}) {
  const { t } = useTranslation();

  const monthSales = Number(monthSalesValue ?? 0);
  const pct = Number(employee.commission_percent ?? 0);
  const salary = Number(employee.monthly_salary ?? 0);
  const bonus = Math.round((monthSales * pct) / 100);
  const initials =
    String(employee.full_name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w: string) => w[0]?.toUpperCase())
      .join('') || '?';
  const roleKey = `role_${employee.role}` as any;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
      <div className="space-y-4 lg:col-span-2 lg:space-y-6">
        {/* Xodim kartochkasi */}
        <section className="overflow-hidden rounded-[26px] bg-gradient-to-br from-rose to-[#6d5dfc] p-5 text-white shadow-[0_12px_32px_-18px_rgb(79_70_229/0.7)]">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] bg-white/15 text-[24px] font-bold">{initials}</span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[24px] font-bold leading-tight tracking-tight">{employee.full_name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/90 px-3 py-1 text-[13px] font-semibold text-rose">{t(roleKey)}</span>
                <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium ${employee.is_active ? 'bg-white/15' : 'bg-black/20'}`}>
                  <span className={`h-2 w-2 rounded-full ${employee.is_active ? 'bg-emerald-300' : 'bg-white/50'}`} />
                  {employee.is_active ? t('active') : t('inactive')}
                </span>
                {employee.branches?.name && <span className="rounded-full bg-white/15 px-3 py-1 text-[13px]">{employee.branches.name}</span>}
              </div>
            </div>
          </div>
          {employee.phone && (
            <a href={`tel:${employee.phone}`} className="mt-4 flex h-11 items-center justify-center gap-2 rounded-2xl bg-white/15 font-data text-[15px] font-semibold active:bg-white/25">
              <Phone size={16} /> {employee.phone}
            </a>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/[0.12] px-3 py-2.5">
              <p className="font-data text-[18px] font-bold leading-none">{formatNumber(monthSales)}</p>
              <p className="mt-1 text-[11px] leading-tight text-white/75">{t('emp_month_sales')}</p>
            </div>
            <div className="rounded-2xl bg-white/[0.12] px-3 py-2.5">
              <p className="font-data text-[18px] font-bold leading-none">{formatNumber(bonus)}</p>
              <p className="mt-1 text-[11px] leading-tight text-white/75">KPI · {pct}%</p>
            </div>
            <div className="rounded-2xl bg-white/[0.12] px-3 py-2.5">
              <p className="font-data text-[18px] font-bold leading-none">{formatNumber(salary + bonus)}</p>
              <p className="mt-1 text-[11px] leading-tight text-white/75">{t('total_pay_col')}</p>
            </div>
          </div>
        </section>

        <section className="rounded-[24px] bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
          <p className="mb-4 text-[19px] font-bold text-ink">{t('basic_info')}</p>
          <EmployeeBasicInfoForm
            employeeId={employee.id}
            fullName={employee.full_name}
            phone={employee.phone}
            commissionPercent={pct}
            monthlySalary={salary}
          />
        </section>

        <section className="rounded-[24px] bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
          <p className="mb-3 text-[19px] font-bold text-ink">{t('payroll_history_title')}</p>
          {payrollHistory.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose/[0.08] text-rose">
                <Wallet size={26} />
              </span>
              <p className="mt-3 text-[16px] font-semibold text-ink">{t('no_payroll_history')}</p>
              <p className="mt-1 max-w-xs text-[13px] leading-snug text-warm-gray">
                Xodimlar sahifasidagi «•••» → «{t('calculate_payroll_button')}» bosilganda shu yerda oylik yozuvi paydo bo&apos;ladi.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {payrollHistory.map((row: any) => (
                <li key={row.id} className="rounded-2xl bg-ink/[0.03] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[15px] font-semibold text-ink">
                        {formatDate(row.period_start)} — {formatDate(row.period_end)}
                      </p>
                      <p className="text-[12px] text-warm-gray">{formatDateTime(row.calculated_at)}</p>
                    </div>
                    <p className="font-data text-[18px] font-bold text-ink">{formatNumber(Number(row.total_pay))}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-[13px]">
                    <div className="rounded-xl bg-surface px-3 py-2">
                      <p className="text-[11px] text-warm-gray">{t('total_sales_col')}</p>
                      <p className="font-data font-semibold text-ink">{formatNumber(Number(row.total_sales))}</p>
                    </div>
                    <div className="rounded-xl bg-surface px-3 py-2">
                      <p className="text-[11px] text-warm-gray">KPI · {row.commission_percent}%</p>
                      <p className="font-data font-semibold text-sage">{formatNumber(Number(row.kpi_bonus))}</p>
                    </div>
                    <div className="rounded-xl bg-surface px-3 py-2">
                      <p className="text-[11px] text-warm-gray">{t('salary_col')}</p>
                      <p className="font-data font-semibold text-ink">{formatNumber(Number(row.monthly_salary))}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div>
        <div className="mb-6">
          <StaffPermissionsSection
            employeeId={employee.id}
            role={employee.role}
            initial={{ canWholesale: !!employee.can_wholesale, canSeeCost: !!employee.can_see_cost, canManageShift: !!employee.can_manage_shift, canWriteOff: !!employee.can_write_off }}
          />
        </div>
        <EmployeeManagementPanel
          useTills={useTills}
          employeeId={employee.id}
          currentRole={employee.role}
          isActive={employee.is_active}
          currentBranchId={employee.branch_id}
          currentTillId={employee.till_id}
          employeePhone={employee.phone}
          branches={branches}
          isSelf={employee.id === currentUserId}
        />
      </div>
    </div>
  );
}
