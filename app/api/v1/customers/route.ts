import { tokenOrFilters } from '@/lib/search';
import { dbError, isoParam, list, paging, tdb, withApi } from '@/lib/api/auth';
import { CUSTOMER_SELECT, shapeCustomer } from '@/lib/api/shape';

export const dynamic = 'force-dynamic';

/** GET /api/v1/customers ?phone= &q= &updated_since=ISO &limit &offset */
export const GET = withApi({ resource: 'customers' }, async (req, ctx) => {
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;

  let q = tdb(ctx)
    .from('customers')
    .select(CUSTOMER_SELECT, { count: 'exact' })
    .eq('tenant_id', ctx.tenant.id)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1);

  const phone = sp.get('phone')?.replace(/[^\d]/g, '');
  if (phone) q = q.like('phone', `%${phone.slice(-9)}`);
  for (const f of tokenOrFilters(sp.get('q') ?? '', ['full_name'])) q = q.or(f);
  const since = isoParam(req, 'updated_since');
  if (since) q = q.gte('updated_at', since);

  const { data, error, count } = await q;
  if (error) return dbError(error.message);
  return list((data ?? []).map(shapeCustomer), limit, offset, count);
});
