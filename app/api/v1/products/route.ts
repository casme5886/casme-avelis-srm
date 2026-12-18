import { tokenOrFilters } from '@/lib/search';
import { dbError, isoParam, list, paging, tdb, withApi } from '@/lib/api/auth';
import { PRODUCT_SELECT, shapeProduct } from '@/lib/api/shape';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/products
 *   ?limit=50&offset=0 &updated_since=ISO &sku= &barcode= &q=matn &include_inactive=1
 */
export const GET = withApi({ resource: 'products' }, async (req, ctx) => {
  const { limit, offset } = paging(req);
  const sp = req.nextUrl.searchParams;
  const since = isoParam(req, 'updated_since');

  let q = tdb(ctx)
    .from('products')
    .select(PRODUCT_SELECT, { count: 'exact' })
    .eq('tenant_id', ctx.tenant.id)
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1);

  // updated_since bilan o'chirilganlar ham qaytadi (is_active=false) — sinxronlash uchun.
  if (!since) q = q.is('deleted_at', null);
  if (!sp.get('include_inactive') && !since) q = q.eq('is_active', true);
  if (since) q = q.gte('updated_at', since);
  if (sp.get('sku')) q = q.eq('sku', sp.get('sku')!);
  if (sp.get('barcode')) {
    const c = sp.get('barcode')!.replace(/[^\w.\-]/g, '');
    q = q.or(`barcode.eq.${c},extra_barcodes.cs.{${c}}`);
  }
  for (const f of tokenOrFilters(sp.get('q') ?? '', ['sku', 'barcode', 'name_i18n->>uz', 'name_i18n->>ru'])) q = q.or(f);

  const { data, error, count } = await q;
  if (error) return dbError(error.message);
  let rows = data ?? [];
  // Ota mahsuloti arxivlangan/o'chirilgan variantlar ham chiqmaydi (kassadagi qoida bilan bir xil).
  // Masalan, eski «Chexol» arxivlanganda uning «Chexol / iPhone 11» variantlari tashqi ilovalarda qolib ketmasin.
  if (!since && !sp.get('include_inactive')) {
    const parentIds = Array.from(new Set(rows.map((r: any) => r.parent_id).filter(Boolean)));
    if (parentIds.length) {
      const { data: parents, error: pe } = await tdb(ctx)
        .from('products')
        .select('id')
        .eq('tenant_id', ctx.tenant.id)
        .in('id', parentIds)
        .is('deleted_at', null)
        .eq('is_active', true)
        .eq('is_variant_parent', true);
      if (pe) return dbError(pe.message);
      const alive = new Set((parents ?? []).map((x: any) => x.id));
      rows = rows.filter((r: any) => !r.parent_id || alive.has(r.parent_id));
    }
  }
  return list(rows.map(shapeProduct), limit, offset, count);
});
