import { listWarehousesAction } from '@/lib/actions/warehouse';
import { DefectCreateForm } from '@/components/operations/defect-create-form';
import { NewDefectHeader } from '@/components/operations/new-defect-header';

export default async function NewDefectPage() {
  const warehouses = await listWarehousesAction();

  return (
    <div className="max-w-xl space-y-6">
      <NewDefectHeader />
      <DefectCreateForm warehouses={warehouses} />
    </div>
  );
}
