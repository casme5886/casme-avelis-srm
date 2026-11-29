'use server';

import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-role';
import { createAdminClient } from '@/lib/supabase/admin';
import { apiModuleOn, generateKey, API_RESOURCES } from '@/lib/api/auth';
import { generateWebhookSecret, postWebhook, validateWebhookUrl, WEBHOOK_EVENTS } from '@/lib/api/webhooks';
import { getTenantById } from '@/lib/tenant/server';

export type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  resources: string[] | null;
  warehouse_ids: string[] | null;
  expires_at: string | null;
  allowed_ips: string[] | null;
  created_at: string;
  last_used_at: string | null;
  req24: number;
  err24: number;
};

export type WebhookRow = {
  id: string;
  url: string;
  events: string[];
  is_active: boolean;
  failure_streak: number;
  last_status: number | null;
  last_error: string | null;
  last_sent_at: string | null;
  created_at: string;
  pending: number;
};

export type ApiLogRow = { id: number; method: string; path: string; status: number; ms: number; ip: string | null; error: string | null; created_at: string };
export type DeliveryRow = { id: string; event: string; status: string; attempts: number; response_status: number | null; error: string | null; created_at: string; sent_at: string | null };

async function admin() {
  const user = await requireRole(['admin']);
  return { user, db: createAdminClient(user.tenantId ?? undefined), tid: user.tenantId as string };
}

export async function listApiKeysAction() {
  const { user, db, tid } = await admin();
  const tenant = user.tenantId ? await getTenantById(user.tenantId) : null;
  const enabled = !!tenant && apiModuleOn(tenant);
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [{ data: keys }, { data: logs }, { data: hooks }, { data: pend }, { data: whs }] = await Promise.all([
    db
      .from('api_keys')
      .select('id, name, prefix, scopes, resources, warehouse_ids, expires_at, allowed_ips, created_at, last_used_at')
      .eq('tenant_id', tid)
      .is('revoked_at', null)
      .order('created_at', { ascending: false }),
    db.from('api_request_logs').select('key_id, status').eq('tenant_id', tid).gte('created_at', since).limit(20000),
    db
      .from('webhook_endpoints')
      .select('id, url, events, is_active, failure_streak, last_status, last_error, last_sent_at, created_at')
      .eq('tenant_id', tid)
      .order('created_at'),
    db.from('webhook_deliveries').select('endpoint_id').eq('tenant_id', tid).eq('status', 'pending').limit(5000),
    db.from('warehouses').select('id, name').eq('tenant_id', tid).eq('is_active', true).order('created_at'),
  ]);
  const L = (logs ?? []) as { key_id: string; status: number }[];
  return {
    enabled,
    warehouses: (whs ?? []) as { id: string; name: string }[],
    keys: ((keys ?? []) as any[]).map(
      (k): ApiKeyRow => ({
        ...k,
        req24: L.filter((l) => l.key_id === k.id).length,
        err24: L.filter((l) => l.key_id === k.id && l.status >= 400).length,
      })
    ),
    webhooks: ((hooks ?? []) as any[]).map(
      (h): WebhookRow => ({ ...h, pending: ((pend ?? []) as any[]).filter((p) => p.endpoint_id === h.id).length })
    ),
  };
}

/** Yangi kalit — to'liq kalit FAQAT shu javobda qaytadi (bazada xeshi). */
export async function createApiKeyAction(input: {
  name: string;
  write: boolean;
  resources: string[];
  warehouseIds: string[];
  expiresDays: number | null;
  ips: string;
}) {
  const { user, db, tid } = await admin();
  const name = input.name.trim().slice(0, 60);
  if (!name) return { error: 'Kalit nomini yozing' };
  const resources = input.resources.filter((r) => (API_RESOURCES as readonly string[]).includes(r));
  if (!resources.length) return { error: "Kamida bitta bo'limni tanlang" };
  const ips = input.ips
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (ips.length > 20) return { error: "Ko'pi bilan 20 ta IP manzil" };
  if (ips.some((ip) => !/^[0-9a-fA-F:.]{3,45}$/.test(ip))) return { error: "IP manzil noto'g'ri" };

  let warehouseIds: string[] | null = null;
  if (input.warehouseIds.length) {
    const { data } = await db.from('warehouses').select('id').eq('tenant_id', tid).in('id', input.warehouseIds);
    warehouseIds = ((data ?? []) as { id: string }[]).map((w) => w.id);
    if (!warehouseIds.length) return { error: 'Ombor topilmadi' };
  }

  const { count } = await db.from('api_keys').select('id', { count: 'exact', head: true }).eq('tenant_id', tid).is('revoked_at', null);
  if ((count ?? 0) >= 10) return { error: "Ko'pi bilan 10 ta faol kalit" };
  const k = generateKey();
  const { error } = await db.from('api_keys').insert({
    tenant_id: tid,
    name,
    prefix: k.prefix,
    key_hash: k.hash,
    scopes: input.write ? ['read', 'write'] : ['read'],
    resources: resources.length === API_RESOURCES.length ? null : resources,
    warehouse_ids: warehouseIds,
    expires_at: input.expiresDays ? new Date(Date.now() + input.expiresDays * 86_400_000).toISOString() : null,
    allowed_ips: ips.length ? ips : null,
    created_by: user.id,
  });
  if (error) return { error: error.message };
  revalidatePath('/settings/api');
  return { ok: true, key: k.key };
}

export async function revokeApiKeyAction(id: string) {
  const { db, tid } = await admin();
  const { error } = await db.from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id).eq('tenant_id', tid);
  if (error) return { error: error.message };
  revalidatePath('/settings/api');
  return { ok: true };
}

/** Kalitning oxirgi so'rovlari (jurnal). */
export async function getApiKeyLogsAction(keyId: string) {
  const { db, tid } = await admin();
  const { data } = await db
    .from('api_request_logs')
    .select('id, method, path, status, ms, ip, error, created_at')
    .eq('tenant_id', tid)
    .eq('key_id', keyId)
    .order('created_at', { ascending: false })
    .limit(30);
  return (data ?? []) as ApiLogRow[];
}

export async function createWebhookAction(input: { url: string; events: string[] }) {
  const { db, tid } = await admin();
  const url = input.url.trim();
  const events = input.events.filter((e) => (WEBHOOK_EVENTS as readonly string[]).includes(e));
  if (!events.length) return { error: 'Kamida bitta hodisani tanlang' };
  const bad = await validateWebhookUrl(url);
  if (bad) return { error: bad };
  const { count } = await db.from('webhook_endpoints').select('id', { count: 'exact', head: true }).eq('tenant_id', tid);
  if ((count ?? 0) >= 5) return { error: "Ko'pi bilan 5 ta webhook manzili" };
  const secret = generateWebhookSecret();
  const { error } = await db.from('webhook_endpoints').insert({ tenant_id: tid, url, secret, events });
  if (error) return { error: error.message };
  revalidatePath('/settings/api');
  return { ok: true, secret };
}

export async function updateWebhookAction(id: string, patch: { is_active?: boolean; events?: string[] }) {
  const { db, tid } = await admin();
  const upd: Record<string, unknown> = {};
  if (typeof patch.is_active === 'boolean') {
    upd.is_active = patch.is_active;
    if (patch.is_active) upd.failure_streak = 0;
  }
  if (patch.events) {
    const ev = patch.events.filter((e) => (WEBHOOK_EVENTS as readonly string[]).includes(e));
    if (!ev.length) return { error: 'Kamida bitta hodisani tanlang' };
    upd.events = ev;
  }
  const { error } = await db.from('webhook_endpoints').update(upd).eq('id', id).eq('tenant_id', tid);
  if (error) return { error: error.message };
  revalidatePath('/settings/api');
  return { ok: true };
}

export async function deleteWebhookAction(id: string) {
  const { db, tid } = await admin();
  const { error } = await db.from('webhook_endpoints').delete().eq('id', id).eq('tenant_id', tid);
  if (error) return { error: error.message };
  revalidatePath('/settings/api');
  return { ok: true };
}

/** Sinov xabari — darhol yuboriladi, natija qaytadi. */
export async function testWebhookAction(id: string) {
  const { db, tid } = await admin();
  const { data } = await db.from('webhook_endpoints').select('url, secret').eq('id', id).eq('tenant_id', tid).maybeSingle();
  if (!data) return { error: 'Topilmadi' };
  const r = await postWebhook((data as any).url, (data as any).secret, crypto.randomUUID(), 'ping', { message: 'Merko webhook test' });
  await db
    .from('webhook_endpoints')
    .update({ last_status: r.status || null, last_error: r.error, last_sent_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', tid);
  revalidatePath('/settings/api');
  return { ok: r.status >= 200 && r.status < 300, status: r.status, error: r.error };
}

export async function getWebhookDeliveriesAction(id: string) {
  const { db, tid } = await admin();
  const { data } = await db
    .from('webhook_deliveries')
    .select('id, event, status, attempts, response_status, error, created_at, sent_at')
    .eq('tenant_id', tid)
    .eq('endpoint_id', id)
    .order('created_at', { ascending: false })
    .limit(30);
  return (data ?? []) as DeliveryRow[];
}
