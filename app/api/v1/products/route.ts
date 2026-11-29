import type { NextRequest } from 'next/server';
import { authenticateApi, isoParam, list, paging, tdb } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

const nameOf = (i18n: Record<string, string> | null) => (i18n ? i18n.uz || i18n.ru || i18n.en || Object.values(i18n)[0] || '' : '');

/**
 * GET /api/v1/products
 *   ?limit=50&offset=0 &updated_since=ISO &sku= &barcode= &q=matn &include_inactive=1
 */
export async function GET(req: NextRequest) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;

  let q = tdb(a.ctx)
    .from('products')
    .select(
      'id, sku, barcode, name_i18n, unit, sale_price, wholesale_price, image_url, is_active, is_bundle, is_weighted, parent_id, is_variant_parent, variant_attributes, category:categories(id, name), brand:brands(id, name), created_at, updated_at',
      { count: 'exact' }
    )
    .eq('tenant_id', a.ctx.tenant.id)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (!sp.get('include_inactive')) q = q.eq('is_active', true);
  const since = isoParam(req, 'updated_since');
  if (since) q = q.gte('updated_at', since);
  if (sp.get('sku')) q = q.eq('sku', sp.get('sku')!);
  if (sp.get('barcode')) q = q.eq('barcode', sp.get('barcode')!);
  const text = sp.get('q')?.trim().replace(/[%,()]/g, ' ');
  if (text) q = q.or(`sku.ilike.%${text}%,barcode.ilike.%${text}%,name_i18n->>uz.ilike.%${text}%,name_i18n->>ru.ilike.%${text}%`);

  const { data, error, count } = await q;
  if (error) return Response.json({ error: { code: 'db_error', message: error.message } }, { status: 500 });

  const rows = (data ?? []).map((p: any) => ({
    id: p.id,
    sku: p.sku,
    barcode: p.barcode,
    name: nameOf(p.name_i18n),
    names: p.name_i18n ?? {},
    unit: p.unit,
    price: Number(p.sale_price),
    wholesale_price: p.wholesale_price == null ? null : Number(p.wholesale_price),
    image_url: p.image_url,
    is_active: p.is_active,
    is_bundle: p.is_bundle,
    is_weighted: !!p.is_weighted,
    parent_id: p.parent_id ?? null,
    is_variant_parent: !!p.is_variant_parent,
    variant_attributes: p.variant_attributes ?? null,
    category: p.category ?? null,
    brand: p.brand ?? null,
    created_at: p.created_at,
    updated_at: p.updated_at,
  }));
  return list(rows, limit, offset, count);
}
