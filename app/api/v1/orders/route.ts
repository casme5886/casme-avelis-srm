import type { NextRequest } from 'next/server';
import { authenticateApi, isoParam, list, paging, tdb } from '@/lib/api/auth';
import { shapeOrder, ORDER_SELECT } from '@/lib/api/orders';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/orders — sotuvlar/buyurtmalar (mahsulotlari va to'lovlari bilan).
 *   ?from=ISO &to=ISO &updated_since=ISO &status= &warehouse_id= &customer_id= &limit &offset
 */
export async function GET(req: NextRequest) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;

  let q = tdb(a.ctx)
    .from('orders')
    .select(ORDER_SELECT, { count: 'exact' })
    .eq('tenant_id', a.ctx.tenant.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  const from = isoParam(req, 'from');
  const to = isoParam(req, 'to');
  const since = isoParam(req, 'updated_since');
  if (from) q = q.gte('created_at', from);
  if (to) q = q.lte('created_at', to);
  if (since) q = q.gte('updated_at', since);
  if (sp.get('status')) q = q.eq('status', sp.get('status')!);
  if (sp.get('warehouse_id')) q = q.eq('warehouse_id', sp.get('warehouse_id')!);
  if (sp.get('customer_id')) q = q.eq('customer_id', sp.get('customer_id')!);

  const { data, error, count } = await q;
  if (error) return Response.json({ error: { code: 'db_error', message: error.message } }, { status: 500 });
  return list((data ?? []).map(shapeOrder), limit, offset, count);
}
