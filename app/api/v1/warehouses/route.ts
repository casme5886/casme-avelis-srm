import { NextResponse } from 'next/server';
import { dbError, tdb, withApi } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** GET /api/v1/warehouses — omborlar (kalitga ruxsat berilganlari). */
export const GET = withApi({ resource: 'stock' }, async (_req, ctx) => {
  let q = tdb(ctx)
    .from('warehouses')
    .select('id, name, is_active, branch:branches(id, name, address, phone)')
    .eq('tenant_id', ctx.tenant.id)
    .order('created_at');
  if (ctx.warehouseIds) q = q.in('id', ctx.warehouseIds);
  const { data, error } = await q;
  if (error) return dbError(error.message);
  return NextResponse.json({ data: data ?? [] });
});
