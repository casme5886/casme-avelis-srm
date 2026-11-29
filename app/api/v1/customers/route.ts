import type { NextRequest } from 'next/server';
import { authenticateApi, isoParam, list, paging, tdb } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** GET /api/v1/customers ?phone= &q= &updated_since=ISO &limit &offset */
export async function GET(req: NextRequest) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;

  let q = tdb(a.ctx)
    .from('customers')
    .select('id, full_name, phone, gender, bonus_balance, total_debt, tier:loyalty_tiers(id, name), created_at, updated_at', { count: 'exact' })
    .eq('tenant_id', a.ctx.tenant.id)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1);

  const phone = sp.get('phone')?.replace(/[^\d]/g, '');
  if (phone) q = q.ilike('phone', `%${phone.slice(-9)}%`);
  const text = sp.get('q')?.trim().replace(/[%,()]/g, ' ');
  if (text) q = q.ilike('full_name', `%${text}%`);
  const since = isoParam(req, 'updated_since');
  if (since) q = q.gte('updated_at', since);

  const { data, error, count } = await q;
  if (error) return Response.json({ error: { code: 'db_error', message: error.message } }, { status: 500 });

  const rows = (data ?? []).map((c: any) => ({
    id: c.id,
    name: c.full_name,
    phone: c.phone,
    gender: c.gender ?? null,
    bonus_balance: Number(c.bonus_balance),
    debt: Number(c.total_debt),
    tier: c.tier ?? null,
    created_at: c.created_at,
    updated_at: c.updated_at,
  }));
  return list(rows, limit, offset, count);
}
