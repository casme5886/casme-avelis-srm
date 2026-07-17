import {
  getSupplierByIdAction,
  getSupplierPerformanceAction,
  getSupplierPurchaseOrdersAction,
} from '@/lib/actions/suppliers';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { SupplierDetailBody } from '@/components/suppliers/supplier-detail-body';
import { redirect } from 'next/navigation';

export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [supplier, performance, purchaseOrders, user] = await Promise.all([
    getSupplierByIdAction(id),
    getSupplierPerformanceAction(id),
    getSupplierPurchaseOrdersAction(id),
    getCurrentUser(),
  ]);

  if (!user) redirect('/login');
  const isAdmin = user.role === 'admin';

  return (
    <SupplierDetailBody
      supplier={supplier}
      performance={performance}
      purchaseOrders={purchaseOrders}
      isAdmin={isAdmin}
    />
  );
}
