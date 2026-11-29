import { apiError, dbError, isoParam, list, paging, tdb, withApi } from '@/lib/api/auth';
import { STOCK_SELECT, shapeStock } from '@/lib/api/shape';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/stock — qoldiqlar.
 *   ?warehouse_id= &product_id= &sku= &updated_since=ISO &in_stock=1 &limit &offset
 */
export const GET = withApi({ resource: 'stock' }, async (req, ctx) => {
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;
  const wh = sp.get('warehouse_id');
  if (wh && ctx.warehouseIds && !ctx.warehouseIds.includes(wh)) return apiError(403, 'forbidden', "Bu omborga ruxsat yo'q");

  let q = tdb(ctx)
    .from('warehouse_stock')
    .select(STOCK_SELECT, { count: 'exact' })
    .eq('tenant_id', ctx.tenant.id)
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (wh) q = q.eq('warehouse_id', wh);
  else if (ctx.warehouseIds) q = q.in('warehouse_id', ctx.warehouseIds);
  if (sp.get('product_id')) q = q.eq('product_id', sp.get('product_id')!);
  if (sp.get('sku')) q = q.eq('product.sku', sp.get('sku')!);
  if (sp.get('in_stock')) q = q.gt('available_quantity', 0);
  const since = isoParam(req, 'updated_since');
  if (since) q = q.gte('updated_at', since);

  const { data, error, count } = await q;
  if (error) return dbError(error.message);
  return list((data ?? []).map(shapeStock), limit, offset, count);
});
