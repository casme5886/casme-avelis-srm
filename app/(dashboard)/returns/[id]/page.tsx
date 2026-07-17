import { getReturnByIdAction } from '@/lib/actions/operations';
import { ReturnDetailBody } from '@/components/operations/return-detail-body';

export default async function ReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ret = await getReturnByIdAction(id);

  return <ReturnDetailBody ret={ret} />;
}
