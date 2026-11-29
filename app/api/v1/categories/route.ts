import { NextResponse } from 'next/server';
import { tdb, withApi } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** GET /api/v1/categories — kategoriyalar va brendlar. */
export const GET = withApi({ resource: 'products' }, async (_req, ctx) => {
  const db = tdb(ctx);
  const tid = ctx.tenant.id;
  const [{ data: categories }, { data: brands }] = await Promise.all([
    db.from('categories').select('id, name, parent_id').eq('tenant_id', tid).is('deleted_at', null).order('name'),
    db.from('brands').select('id, name').eq('tenant_id', tid).is('deleted_at', null).order('name'),
  ]);
  return NextResponse.json({ data: { categories: categories ?? [], brands: brands ?? [] } });
});
