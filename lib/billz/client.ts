import 'server-only';

// Billz ochiq API (https://docs.billz.io) — faqat O'QISH uchun ishlatiladi.
const HOST = 'https://api-admin.billz.ai';
const PLATFORM_ID = '7d4a4c38-dd84-4902-b744-0488b80a4c01';

export class BillzError extends Error {}

async function call<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'platform-id': PLATFORM_ID,
  };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    let res: Response;
    try {
      res = await fetch(`${HOST}${path}`, { ...init, headers, signal: ctrl.signal, cache: 'no-store' });
    } catch {
      clearTimeout(timer);
      if (attempt === 3) throw new BillzError("Billz serveriga ulanib bo'lmadi");
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 429 || res.status >= 500) {
      if (attempt === 3) throw new BillzError(`Billz javob bermadi (${res.status})`);
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new BillzError("Billz kaliti noto'g'ri yoki ruxsati yetarli emas");
    if (!res.ok) throw new BillzError(`Billz xatosi (${res.status})`);
    return (await res.json()) as T;
  }
  throw new BillzError('Billz javob bermadi');
}

export async function billzLogin(secret: string): Promise<string> {
  const r = await call<{ data?: { access_token?: string } }>('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ secret_token: secret }),
  });
  const token = r?.data?.access_token;
  if (!token) throw new BillzError("Billz kaliti noto'g'ri");
  return token;
}

export type BillzShop = { id: string; name: string };
export async function billzShops(token: string): Promise<BillzShop[]> {
  const r = await call<{ shops?: { id: string; name: string; deleted_at?: number }[] }>('/v1/shop?page=1&limit=100', { token });
  return (r.shops ?? []).filter((s) => !s.deleted_at).map((s) => ({ id: s.id, name: s.name }));
}

export type BillzProduct = {
  id: string;
  name: string;
  sku?: string;
  barcode?: string;
  description?: string;
  is_marked?: boolean;
  categories?: { id: string; name: string; parent_id?: string | null }[] | null;
  brand_name?: string | null;
  measurement_unit?: { name?: string; short_name?: string } | null;
  shop_measurement_values?: { shop_id: string; active_measurement_value?: number }[] | null;
  product_supplier_stock?: { shop_id?: string; wholesale_price?: number; max_supply_price?: number }[] | null;
  supply_price?: number;
  shop_prices?: { shop_id: string; retail_price?: number; supply_price?: number }[] | null;
  main_image_url_full?: string | null;
  main_image_url?: string | null;
  photos?: { photo_url: string; sequence?: number; is_main?: boolean }[] | null;
  parent_id?: string | null;
  is_variative?: boolean;
  product_attributes?: { attribute_name?: string; attribute_value?: string }[] | null;
};

export async function billzProducts(token: string, page: number, limit = 50) {
  const r = await call<{ count?: number; products?: BillzProduct[] }>(
    `/v2/products?page=${page}&limit=${limit}&include_empty_stocks=true`,
    { token }
  );
  return { count: Number(r.count ?? 0), products: r.products ?? [] };
}

export type BillzClient = {
  id: string;
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  birth_date?: string;
  phone_numbers?: string[] | null;
  gender?: string | number | null;
};

export async function billzClients(token: string, page: number, limit = 100) {
  const r = await call<{ count?: number; clients?: BillzClient[] | null }>(`/v1/client?page=${page}&limit=${limit}`, { token });
  return { count: Number(r.count ?? 0), clients: r.clients ?? [] };
}

/** Rasmni yuklab oladi (5 MB gacha, faqat rasm). */
export async function fetchImage(url: string): Promise<{ data: ArrayBuffer; type: string } | null> {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    const res = await fetch(u, { signal: ctrl.signal, cache: 'no-store' }).finally(() => clearTimeout(timer));
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim();
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const data = await res.arrayBuffer();
    if (data.byteLength === 0 || data.byteLength > 5 * 1024 * 1024) return null;
    return { data, type };
  } catch {
    return null;
  }
}
