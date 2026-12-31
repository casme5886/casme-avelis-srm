'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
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
}: {
  employee: any;
  branches: any[];
  currentUserId: string;
  payrollHistory: any[];
}) {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{employee.full_name}</h1>
          <p className="text-sm text-warm-gray">{t('employee_info')}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('basic_info')}</CardTitle>
          </CardHeader>
          <CardContent>
            <EmployeeBasicInfoForm
              employeeId={employee.id}
              fullName={employee.full_name}
              phone={employee.phone}
              commissionPercent={Number(employee.commission_percent ?? 0)}
              monthlySalary={Number(employee.monthly_salary ?? 0)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('payroll_history_title')}</CardTitle>
          </CardHeader>
          <CardContent>
            {payrollHistory.length === 0 ? (
              <EmptyState title={t('no_payroll_history')} description="" />
            ) : (
              <div className="space-y-3">
                {payrollHistory.map((row: any) => (
                  <div key={row.id} className="rounded-lg border border-ink/10 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-ink">
                        {formatDate(row.period_start)} — {formatDate(row.period_end)}
                      </span>
                      <Badge tone="neutral">{formatDateTime(row.calculated_at)}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                      <div>
                        <p className="text-xs text-warm-gray">{t('total_sales_col')}</p>
                        <p className="font-data">{formatNumber(Number(row.total_sales))}</p>
                      </div>
                      <div>
                        <p className="text-xs text-warm-gray">{t('kpi_bonus_col')}</p>
                        <p className="font-data text-sage">
                          {formatNumber(Number(row.kpi_bonus))}
                          <span className="ml-1 text-xs text-warm-gray">({row.commission_percent}%)</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-warm-gray">{t('salary_col')}</p>
                        <p className="font-data text-warm-gray">{formatNumber(Number(row.monthly_salary))}</p>
                      </div>
                      <div>
                        <p className="text-xs text-warm-gray">{t('total_pay_col')}</p>
                        <p className="font-data font-semibold">{formatNumber(Number(row.total_pay))}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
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
