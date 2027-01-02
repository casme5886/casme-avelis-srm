import { getEmployeeByIdAction, listBranchesAction, getEmployeePayrollHistoryAction, getEmployeeMonthSalesMapAction, getUseTillsAction } from '@/lib/actions/employees';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { EmployeeDetailBody } from '@/components/employees/employee-detail-body';
import { redirect } from 'next/navigation';

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [employee, branches, currentUser, payrollHistory, monthSales, useTills] = await Promise.all([
    getEmployeeByIdAction(id),
    listBranchesAction(),
    getCurrentUser(),
    getEmployeePayrollHistoryAction(id).catch(() => []),
    getEmployeeMonthSalesMapAction().catch(() => ({}) as Record<string, number>),
    getUseTillsAction().catch(() => true),
  ]);

  if (!currentUser) redirect('/login');

  return (
    <EmployeeDetailBody
      employee={employee}
      branches={branches}
      currentUserId={currentUser.id}
      payrollHistory={payrollHistory}
      useTills={useTills}
      monthSalesValue={(monthSales as Record<string, number>)[id] ?? 0}
    />
  );
}
