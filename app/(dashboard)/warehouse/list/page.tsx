import { listAllWarehousesAction } from '@/lib/actions/warehouse';
import { listBranchesAction } from '@/lib/actions/employees';
import { WarehousesManager } from '@/components/warehouse/warehouses-manager';
import { WarehousesHeader } from '@/components/warehouse/warehouses-header';

export default async function WarehousesListPage() {
  const [warehouses, branches] = await Promise.all([listAllWarehousesAction(), listBranchesAction()]);

  return (
    <div className="space-y-6 animate-fade-in">
      <WarehousesHeader />
      <WarehousesManager warehouses={warehouses as any} branches={branches} />
    </div>
  );
}
