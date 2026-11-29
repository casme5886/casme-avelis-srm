import { NextResponse } from 'next/server';
import { apiError, tdb, withApi } from '@/lib/api/auth';
import { ORDER_SELECT, shapeOrder } from '@/lib/api/shape';

export const dynamic = 'force-dynamic';

/** GET /api/v1/orders/:id — bitta sotuv (id, chek raqami yoki ?by=external bilan tashqi raqam). */
export const GET = withApi<{ id: string }>({ resource: 'orders' }, async (req, ctx, params) => {
  const db = tdb(ctx);
  let orderId: string | null = null;
  if (req.nextUrl.searchParams.get('by') === 'external') {
    const { data: m } = await db.from('external_order_map').select('order_id').eq('tenant_id', ctx.tenant.id).eq('external_order_id', params.id).maybeSingle();
    orderId = (m as any)?.order_id ?? null;
    if (!orderId) return apiError(404, 'not_found', 'Sotuv topilmadi');
  }
  const isUuid = /^[0-9a-f-]{36}$/i.test(params.id);
  let q = db.from('orders').select(ORDER_SELECT).eq('tenant_id', ctx.tenant.id);
  q = orderId ? q.eq('id', orderId) : q.eq(isUuid ? 'id' : 'order_number', params.id);
  if (ctx.warehouseIds) q = q.in('warehouse_id', ctx.warehouseIds);
  const { data } = await q.maybeSingle();
  if (!data) return apiError(404, 'not_found', 'Sotuv topilmadi');
  return NextResponse.json({ data: shapeOrder(data) });
});
