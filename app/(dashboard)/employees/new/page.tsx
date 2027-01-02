import { listBranchesAction, getUseTillsAction } from '@/lib/actions/employees';
import { EmployeeCreateForm } from '@/components/employees/employee-create-form';

export default async function NewEmployeePage() {
  const [branches, useTills] = await Promise.all([listBranchesAction(), getUseTillsAction().catch(() => true)]);
  return <EmployeeCreateForm branches={branches} useTills={useTills} />;
}
