import { getEmployeeByIdAction, listBranchesAction, getEmployeePayrollHistoryAction } from '@/lib/actions/employees';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { EmployeeDetailBody } from '@/components/employees/employee-detail-body';
import { redirect } from 'next/navigation';

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [employee, branches, currentUser, payrollHistory] = await Promise.all([
    getEmployeeByIdAction(id),
    listBranchesAction(),
    getCurrentUser(),
    getEmployeePayrollHistoryAction(id).catch(() => []),
  ]);

  if (!currentUser) redirect('/login');

  return (
    <EmployeeDetailBody
      employee={employee}
      branches={branches}
      currentUserId={currentUser.id}
      payrollHistory={payrollHistory}
    />
  );
}
