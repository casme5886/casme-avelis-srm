import 'server-only';
import { storeQrKey as storeQrKeyFor } from './qr-key';
import { createAdminClient } from '@/lib/supabase/admin';
import { getR2PublicUrl } from '@/lib/utils/r2-client';
import { coordsFromMapUrl } from '@/lib/store-page/platforms';
import { parseSchedule, scheduleSummary, type WeekSchedule } from '@/lib/store-page/schedule';

// Ommaviy (kirishsiz) do'kon ma'lumotlari: Merko katalogi (bot) va do'kon sahifasi (/s/...).

export type PublicStore = {
  slug: string;
  name: string;
  logo: string | null;
  address: string | null;
  phone: string | null;
  hours: string | null;
  mapUrl: string | null;
  bio: string | null;
  links: { platform: string; url: string; label?: string }[];
  online: boolean;
  lat: number | null;
  lng: number | null;
  schedule: WeekSchedule | null;
  category: string | null;
  /** Sahifa o'chirilgan bo'lsa ham Merko ichidan ochish uchun kalit. */
  key?: string;
};

/** offline — onlayn sotuvi o'chirilgan: ko'rinadi, lekin faqat do'konda sotiladi. */
export type PublicProduct = { id: string; name: string; price: number; qty: number; image: string | null; category: string | null; offline?: boolean; brand?: string | null };

type Row = PublicStore & { tenantId: string; pageEnabled: boolean };

/** Barcha faol do'konlar (onlayn yoqilgan/yoqilmaganidan qat'i nazar). */
export async function loadStores(): Promise<Row[]> {
  const db = createAdminClient();
  const { data: tenants } = await db.from('tenants').select('id, slug, name, status, is_demo, catalog_banned').eq('status', 'active');
  const list = ((tenants ?? []) as any[]).filter((t) => t.slug !== 'system' && !t.is_demo);
  if (!list.length) return [];
  const { data: cs } = await db
    .from('company_settings')
    .select('tenant_id, company_name, company_logo_url, company_address, company_phone, working_hours, map_url, catalog_public, store_bio, store_links, geo_lat, geo_lng, working_schedule, store_page_enabled, store_category')
    .in('tenant_id', list.map((t) => t.id));
  const byTenant = new Map(((cs ?? []) as any[]).map((c) => [c.tenant_id, c]));
  return list
    .map((t) => {
      const c = byTenant.get(t.id) ?? {};
      return {
        tenantId: t.id as string,
        slug: t.slug as string,
        name: (c.company_name as string) || (t.name as string),
        logo: (c.company_logo_url as string) ?? null,
        address: (c.company_address as string) ?? null,
        phone: (c.company_phone as string) ?? null,
        hours: (() => {
          const sc = parseSchedule(c.working_schedule);
          return sc ? scheduleSummary(sc) : ((c.working_hours as string) ?? null);
        })(),
        schedule: parseSchedule(c.working_schedule),
        mapUrl: (c.map_url as string) ?? null,
        bio: (c.store_bio as string) ?? null,
        links: Array.isArray(c.store_links) ? c.store_links : [],
        online: c.catalog_public !== false && !t.catalog_banned,
        pageEnabled: c.store_page_enabled !== false,
        category: (c.store_category as string) ?? null,
        ...(() => {
          if (c.geo_lat != null && c.geo_lng != null) return { lat: Number(c.geo_lat), lng: Number(c.geo_lng) };
          const g = coordsFromMapUrl(c.map_url);
          return { lat: g?.lat ?? null, lng: g?.lng ?? null };
        })(),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function onlineStores(): Promise<PublicStore[]> {
  return (await loadStores())
    .filter((s) => s.online)
    .map(({ tenantId: _t, pageEnabled, ...s }) => (pageEnabled ? s : { ...s, key: storeQrKeyFor(s.slug) }));
}

export async function storeBySlug(slug: string): Promise<Row | null> {
  if (!/^[a-z0-9-]{1,63}$/.test(slug)) return null;
  return (await loadStores()).find((s) => s.slug === slug) ?? null;
}

export async function storeCatalog(tenantId: string, q: string, offset: number, limit = 40, filter: { category?: string | null; brand?: string | null } = {}) {
  const { data } = await createAdminClient().rpc('public_store_catalog' as any, {
    p_tenant: tenantId,
    p_q: (q ?? '').trim().slice(0, 60),
    p_limit: limit + 1,
    p_offset: Math.max(0, offset | 0),
    p_category: filter.category || null,
    p_brand: filter.brand || null,
  } as any);
  const rows: PublicProduct[] = ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    price: Number(r.price),
    qty: Number(r.qty),
    image: r.image ? getR2PublicUrl(r.image as string) : null,
    category: (r.category as string) ?? null,
    offline: r.offline === true,
    brand: (r.brand as string) ?? null,
  }));
  return { products: rows.slice(0, limit), hasMore: rows.length > limit };
}

/** Do'kondagi mavjud kategoriyalar va brendlar (filtr uchun), mahsulot soni bilan. */
export async function storeFacets(tenantId: string) {
  const { data } = await createAdminClient().rpc('public_store_facets' as any, { p_tenant: tenantId } as any);
  const rows = (data ?? []) as { kind: string; name: string; n: number }[];
  return {
    categories: rows.filter((r) => r.kind === 'category').map((r) => ({ name: r.name, n: Number(r.n) })),
    brands: rows.filter((r) => r.kind === 'brand').map((r) => ({ name: r.name, n: Number(r.n) })),
  };
}
