'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { verifyInitData } from '@/lib/telegram/webapp';
import { getCustomerSummary, getMyQrDataUrl, getCustomerReceipt } from '@/lib/telegram/customers';

/**
 * Telegram Mini App orqali xodimni parolsiz tizimga kiritish:
 * initData tekshiriladi → chat bog'langan xodim topiladi → bir martalik
 * kirish kaliti (magic link token) qaytariladi, brauzer uni sessiyaga
 * almashtiradi.
 */
export async function tgStaffLoginAction(initData: string): Promise<{ tokenHash?: string; customer?: boolean; error?: string }> {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { error: "Telegram ma'lumoti tasdiqlanmadi. Botni qayta oching." };
  const db = createAdminClient();
  const { data: link } = await db
    .from('telegram_users')
    .select('employee_id, profiles!inner(is_active)')
    .eq('chat_id', tgUser.id)
    .eq('is_active', true)
    .maybeSingle();
  const employeeId = (link as any)?.employee_id as string | undefined;
  if (!employeeId || (link as any)?.profiles?.is_active === false) return { customer: true };

  const { data: u, error: uErr } = await db.auth.admin.getUserById(employeeId);
  if (uErr || !u?.user?.email) return { error: 'Xodim hisobi topilmadi' };
  const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email: u.user.email });
  if (error || !data?.properties?.hashed_token) return { error: error?.message ?? 'Kirish kaliti yaratilmadi' };
  return { tokenHash: data.properties.hashed_token };
}

/** Mijoz kabineti (Mini App): bonus, qarz va xaridlar. */
export async function tgCustomerPortalAction(initData: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser)
    return { error: "Telegram ma'lumoti tasdiqlanmadi", stores: [] as Awaited<ReturnType<typeof getCustomerSummary>>, name: '', qr: null as Awaited<ReturnType<typeof getMyQrDataUrl>> };
  const [stores, qr] = await Promise.all([getCustomerSummary(tgUser.id), getMyQrDataUrl(tgUser.id)]);
  return { stores, name: qr?.name || tgUser.first_name || '', qr };
}

/** Mijoz kabineti: bitta xarid cheki. */
export async function tgCustomerReceiptAction(initData: string, orderId: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return null;
  return getCustomerReceipt(tgUser.id, orderId);
}

// =====================================================================
// MERKO DO'KONLARI KATALOGI (mijoz mini-ilovasi)
// Faqat "Merko katalogida ko'rsatish" yoqilgan, faol do'konlar.
// =====================================================================

export type PublicStore = {
  slug: string;
  name: string;
  logo: string | null;
  address: string | null;
  phone: string | null;
  hours: string | null;
  mapUrl: string | null;
};

async function publicStores(): Promise<(PublicStore & { tenantId: string })[]> {
  const db = createAdminClient();
  const { data: tenants } = await db.from('tenants').select('id, slug, name, status, is_demo').eq('status', 'active');
  const list = ((tenants ?? []) as any[]).filter((t) => t.slug !== 'system' && !t.is_demo);
  if (!list.length) return [];
  const { data: cs } = await db
    .from('company_settings')
    .select('tenant_id, company_name, company_logo_url, company_address, company_phone, working_hours, map_url, catalog_public')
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
        hours: (c.working_hours as string) ?? null,
        mapUrl: (c.map_url as string) ?? null,
        visible: c.catalog_public !== false,
      };
    })
    .filter((s) => s.visible)
    .map(({ visible: _v, ...s }) => s)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function tgStoresAction(initData: string): Promise<{ stores: PublicStore[]; error?: string }> {
  if (!verifyInitData(initData)) return { stores: [], error: "Telegram ma'lumoti tasdiqlanmadi" };
  const stores = await publicStores();
  return { stores: stores.map(({ tenantId: _t, ...s }) => s) };
}

export type PublicProduct = { id: string; name: string; price: number; qty: number; image: string | null; category: string | null };

export async function tgStoreCatalogAction(
  initData: string,
  slug: string,
  q: string,
  offset: number
): Promise<{ store: PublicStore | null; products: PublicProduct[]; hasMore: boolean }> {
  if (!verifyInitData(initData)) return { store: null, products: [], hasMore: false };
  const store = (await publicStores()).find((s) => s.slug === slug);
  if (!store) return { store: null, products: [], hasMore: false };
  const LIMIT = 40;
  const { getR2PublicUrl } = await import('@/lib/utils/r2-client');
  const { data } = await createAdminClient().rpc('public_store_catalog' as any, {
    p_tenant: store.tenantId,
    p_q: (q ?? '').trim().slice(0, 60),
    p_limit: LIMIT + 1,
    p_offset: Math.max(0, offset | 0),
  } as any);
  const rows = ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    price: Number(r.price),
    qty: Number(r.qty),
    image: r.image ? getR2PublicUrl(r.image as string) : null,
    category: (r.category as string) ?? null,
  }));
  const { tenantId: _t, ...pub } = store;
  return { store: pub, products: rows.slice(0, LIMIT), hasMore: rows.length > LIMIT };
}
