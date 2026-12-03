import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createClient } from '@/lib/supabase/server';
import { getR2PublicUrl } from '@/lib/utils/r2-client';
import { fail, handle, ok } from '@/lib/kassa/http';

export const dynamic = 'force-dynamic';

/**
 * Sotiladigan mahsulotlar (variantlar alohida), narxlar va kassa filiali
 * omborlaridagi qoldiq. Ilova buni telefonga saqlaydi — qidiruv internetsiz ishlaydi.
 */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await getCurrentUser();
    if (!user) return fail('Sessiya tugagan — qayta kiring', 401);
    const supabase = await createClient();
    const tillId = new URL(req.url).searchParams.get('tillId');

    let branchId: string | null = user.branchId;
    if (tillId) {
      const { data: t } = await supabase.from('tills').select('branch_id').eq('id', tillId).maybeSingle();
      branchId = (t as any)?.branch_id ?? branchId;
    }
    let whQ = supabase.from('warehouses').select('id').eq('is_active', true);
    if (branchId) whQ = whQ.eq('branch_id', branchId);
    const { data: whs } = await whQ;
    const whIds = ((whs ?? []) as any[]).map((w) => w.id as string);

    const pageSize = 1000;
    const products: any[] = [];
    for (let from = 0; from < 20000; from += pageSize) {
      const { data, error } = await supabase
        .from('products')
        .select('id, sku, barcode, name_i18n, sale_price, wholesale_price, unit, parent_id, variant_attributes, is_active, is_variant_parent, allow_free_price, category_id, categories(name)')
        .is('deleted_at', null)
        .eq('is_active', true)
        .eq('is_variant_parent', false)
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      products.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }

    const stock: Record<string, number> = {};
    if (whIds.length) {
      for (let from = 0; from < 50000; from += 1000) {
        const { data } = await supabase.from('warehouse_stock').select('product_id, total_quantity').in('warehouse_id', whIds).range(from, from + 999);
        for (const r of (data ?? []) as any[]) stock[r.product_id] = (stock[r.product_id] ?? 0) + Number(r.total_quantity);
        if (!data || data.length < 1000) break;
      }
    }

    // Muqova rasmlari (variant rasmi bo'lmasa — asosiy mahsulotniki), 100 tadan.
    const ids = Array.from(new Set([...products.map((p) => p.id), ...products.map((p) => p.parent_id).filter(Boolean)]));
    const cover: Record<string, string> = {};
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await supabase
        .from('product_images')
        .select('product_id, path_thumb_small, storage_path')
        .in('product_id', ids.slice(i, i + 100))
        .eq('is_cover', true)
        .is('deleted_at', null);
      for (const r of (data ?? []) as any[]) cover[r.product_id] = getR2PublicUrl(r.path_thumb_small || r.storage_path);
    }

    const parentNames: Record<string, string> = {};
    const parentIds = Array.from(new Set(products.map((p) => p.parent_id).filter(Boolean)));
    for (let i = 0; i < parentIds.length; i += 100) {
      const { data } = await supabase.from('products').select('id, name_i18n').in('id', parentIds.slice(i, i + 100));
      for (const r of (data ?? []) as any[]) parentNames[r.id] = r.name_i18n?.uz ?? '';
    }

    return ok({
      products: products.map((p) => {
        const attrs = p.variant_attributes && typeof p.variant_attributes === 'object' ? Object.values(p.variant_attributes).join(' / ') : '';
        const base = p.name_i18n?.uz || p.name_i18n?.ru || p.sku;
        return {
          id: p.id,
          sku: p.sku,
          barcode: p.barcode ?? null,
          name: p.parent_id && attrs ? `${parentNames[p.parent_id] || base} — ${attrs}` : base,
          price: Number(p.sale_price ?? 0),
          wholesale: p.wholesale_price != null ? Number(p.wholesale_price) : null,
          unit: p.unit ?? 'dona',
          freePrice: !!p.allow_free_price,
          category: p.categories?.name ?? null,
          stock: stock[p.id] ?? 0,
          image: cover[p.id] ?? (p.parent_id ? cover[p.parent_id] : null) ?? null,
        };
      }),
      syncedAt: new Date().toISOString(),
    });
  });
}
