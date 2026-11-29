import type { NextRequest } from 'next/server';
import { authenticateApi, isoParam, list, paging, tdb } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/stock — qoldiqlar.
 *   ?warehouse_id= &product_id= &sku= &updated_since=ISO &in_stock=1 &limit &offset
 */
export async function GET(req: NextRequest) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;

  let q = tdb(a.ctx)
    .from('warehouse_stock')
    .select('product_id, warehouse_id, total_quantity, reserved_quantity, available_quantity, min_quantity, updated_at, product:products!inner(sku, barcode)', {
      count: 'exact',
    })
    .eq('tenant_id', a.ctx.tenant.id)
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (sp.get('warehouse_id')) q = q.eq('warehouse_id', sp.get('warehouse_id')!);
  if (sp.get('product_id')) q = q.eq('product_id', sp.get('product_id')!);
  if (sp.get('sku')) q = q.eq('product.sku', sp.get('sku')!);
  if (sp.get('in_stock')) q = q.gt('available_quantity', 0);
  const since = isoParam(req, 'updated_since');
  if (since) q = q.gte('updated_at', since);

  const { data, error, count } = await q;
  if (error) return Response.json({ error: { code: 'db_error', message: error.message } }, { status: 500 });

  const rows = (data ?? []).map((s: any) => ({
    product_id: s.product_id,
    sku: s.product?.sku ?? null,
    barcode: s.product?.barcode ?? null,
    warehouse_id: s.warehouse_id,
    quantity: Number(s.total_quantity),
    reserved: Number(s.reserved_quantity),
    available: Number(s.available_quantity),
    min_quantity: Number(s.min_quantity),
    updated_at: s.updated_at,
  }));
  return list(rows, limit, offset, count);
}
