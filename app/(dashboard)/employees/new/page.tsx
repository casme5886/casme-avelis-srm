import { listBranchesAction } from '@/lib/actions/employees';
import { Card, CardContent } from '@/components/ui/card';
import { EmployeeCreateForm } from '@/components/employees/employee-create-form';
import { NewEmployeeHeader } from '@/components/employees/new-employee-header';

export default async function NewEmployeePage() {
  const branches = await listBranchesAction();

  return (
    <div className="max-w-xl space-y-6">
      <NewEmployeeHeader />
      <Card>
        <CardContent className="pt-6">
          <EmployeeCreateForm branches={branches} />
        </CardContent>
      </Card>
    </div>
  );
}
