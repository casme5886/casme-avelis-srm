import { listInventoryCountsAction, listWarehousesAction } from '@/lib/actions/warehouse';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { InventoryPageBody } from '@/components/warehouse/inventory-page-body';

export default async function InventoryPage() {
  const [counts, warehouses, user] = await Promise.all([
    listInventoryCountsAction(),
    listWarehousesAction(),
    getCurrentUser(),
  ]);

  const canManage = user?.role === 'admin' || user?.role === 'omborchi';

  return <InventoryPageBody counts={counts} warehouses={warehouses} canManage={canManage} />;
}
