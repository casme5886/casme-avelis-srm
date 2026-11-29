import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { authenticateApi, tdb } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** GET /api/v1/warehouses — omborlar (do'konlar) ro'yxati. */
export async function GET(req: NextRequest) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const { data, error } = await tdb(a.ctx)
    .from('warehouses')
    .select('id, name, is_active, branch:branches(id, name, address, phone)')
    .eq('tenant_id', a.ctx.tenant.id)
    .order('created_at');
  if (error) return Response.json({ error: { code: 'db_error', message: error.message } }, { status: 500 });
  return NextResponse.json({ data: data ?? [] });
}
