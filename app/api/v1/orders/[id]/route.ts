import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, authenticateApi, tdb } from '@/lib/api/auth';
import { shapeOrder, ORDER_SELECT } from '@/lib/api/orders';

export const dynamic = 'force-dynamic';

/** GET /api/v1/orders/:id — bitta sotuv (id yoki chek raqami). */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const isUuid = /^[0-9a-f-]{36}$/i.test(params.id);
  const { data } = await tdb(a.ctx)
    .from('orders')
    .select(ORDER_SELECT)
    .eq('tenant_id', a.ctx.tenant.id)
    .eq(isUuid ? 'id' : 'order_number', params.id)
    .maybeSingle();
  if (!data) return apiError(404, 'not_found', 'Sotuv topilmadi');
  return NextResponse.json({ data: shapeOrder(data) });
}
