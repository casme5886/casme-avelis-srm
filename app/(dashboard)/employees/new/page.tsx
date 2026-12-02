import { listBranchesAction } from '@/lib/actions/employees';
import { EmployeeCreateForm } from '@/components/employees/employee-create-form';

export default async function NewEmployeePage() {
  const branches = await listBranchesAction();
  return <EmployeeCreateForm branches={branches} />;
}
