import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { authenticateApi, tdb } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** GET /api/v1/categories — kategoriyalar va brendlar. */
export async function GET(req: NextRequest) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const db = tdb(a.ctx);
  const tid = a.ctx.tenant.id;
  const [{ data: categories }, { data: brands }] = await Promise.all([
    db.from('categories').select('id, name, parent_id').eq('tenant_id', tid).is('deleted_at', null).order('name'),
    db.from('brands').select('id, name').eq('tenant_id', tid).is('deleted_at', null).order('name'),
  ]);
  return NextResponse.json({ data: { categories: categories ?? [], brands: brands ?? [] } });
}
