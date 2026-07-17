import { getDefectByIdAction, getRelatedStockMovementsForDefectAction } from '@/lib/actions/operations';
import { DefectDetailBody } from '@/components/operations/defect-detail-body';

export default async function DefectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const defect = await getDefectByIdAction(id);
  const movements = await getRelatedStockMovementsForDefectAction(
    defect.product_id,
    defect.warehouse_id
  );

  return <DefectDetailBody defect={defect} movements={movements} />;
}
