import { createHmac, randomBytes } from 'crypto';
import { lookup, resolve4, resolve6 } from 'dns/promises';
import { isIP } from 'net';
import { createAdminClient } from '@/lib/supabase/admin';
import { ORDER_SELECT, PRODUCT_SELECT, STOCK_SELECT, shapeOrder, shapeProduct, shapeStock } from '@/lib/api/shape';

/**
 * Chiquvchi webhooklar: bazadagi triggerlar `webhook_deliveries`ga navbat
 * qo'yadi, rejalashtiruvchi har ~20 soniyada shu yerdagi `deliverWebhooks()`ni
 * chaqiradi. Ma'lumot yuborish paytida yangidan o'qiladi (eng so'nggi holat).
 *
 * Imzo: X-Merko-Signature: sha256=HMAC_SHA256(secret, `${timestamp}.${body}`)
 */

export const WEBHOOK_EVENTS = ['order.created', 'order.updated', 'stock.changed', 'product.updated'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

const BACKOFF_MIN = [1, 5, 30, 120, 360, 1440]; // keyingi urinishlar (daqiqa)
const MAX_ATTEMPTS = BACKOFF_MIN.length + 1;
const DISABLE_AFTER = 50; // ketma-ket muvaffaqiyatsiz yuborishdan keyin manzil o'chadi

export function generateWebhookSecret() {
  return 'whsec_' + randomBytes(24).toString('base64url');
}

export function signPayload(secret: string, timestamp: string, body: string) {
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

function privateIp(ip: string): boolean {
  if (ip.includes(':')) {
    const v = ip.toLowerCase();
    if (v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')) return true;
    const m = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateIp(m[1]) : false;
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Manzil tekshiruvi: faqat https va ichki tarmoq emas (SSRF himoyasi). */
export async function validateWebhookUrl(raw: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "Manzil noto'g'ri";
  }
  if (u.protocol !== 'https:') return 'Faqat https:// manzil qabul qilinadi';
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return 'Ichki manzilga yuborib bo\'lmaydi';
  try {
    // DNS serveridan to'g'ridan-to'g'ri (resolve4/6), bo'lmasa tizim orqali (lookup) — 5 soniya cheklov bilan.
    const within = <T,>(p: Promise<T>) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))]);
    let ips: string[] = [];
    if (isIP(host)) ips = [host];
    else {
      const [a, b] = await Promise.allSettled([within(resolve4(host)), within(resolve6(host))]);
      ips = [...(a.status === 'fulfilled' ? a.value : []), ...(b.status === 'fulfilled' ? b.value : [])];
      if (!ips.length) ips = (await within(lookup(host, { all: true, family: 4 }))).map((r) => r.address);
    }
    if (!ips.length || ips.some(privateIp)) return "Ichki manzilga yuborib bo'lmaydi";
  } catch (e) {
    const code = (e as { code?: string })?.code;
    console.error('[webhooks] dns', host, code, e instanceof Error ? e.message : e);
    return `Domen topilmadi${code ? ` (${code})` : ''}`;
  }
  return null;
}

async function buildData(tenantId: string, event: string, ref: any): Promise<unknown | null> {
  const db = createAdminClient(tenantId);
  if (event === 'order.created' || event === 'order.updated') {
    const { data } = await db.from('orders').select(ORDER_SELECT).eq('id', ref.order_id).eq('tenant_id', tenantId).maybeSingle();
    return data ? shapeOrder(data) : null;
  }
  if (event === 'stock.changed') {
    const { data } = await db
      .from('warehouse_stock')
      .select(STOCK_SELECT)
      .eq('tenant_id', tenantId)
      .eq('product_id', ref.product_id)
      .eq('warehouse_id', ref.warehouse_id)
      .maybeSingle();
    return data ? shapeStock(data) : null;
  }
  if (event === 'product.updated') {
    const { data } = await db.from('products').select(PRODUCT_SELECT).eq('id', ref.product_id).eq('tenant_id', tenantId).maybeSingle();
    return data ? shapeProduct(data) : null;
  }
  if (event === 'ping') return { message: 'Merko webhook test' };
  return null;
}

/** Bitta so'rov yuborish. Natija: HTTP status (0 — tarmoq xatosi) va xato matni. */
export async function postWebhook(url: string, secret: string, deliveryId: string, event: string, data: unknown) {
  const bad = await validateWebhookUrl(url);
  if (bad) return { status: 0, error: bad };
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({ id: deliveryId, event, created_at: new Date().toISOString(), data });
  try {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Merko-Webhooks/1.0',
        'x-merko-event': event,
        'x-merko-delivery': deliveryId,
        'x-merko-timestamp': timestamp,
        'x-merko-signature': signPayload(secret, timestamp, body),
      },
      body,
    });
    return { status: res.status, error: res.ok ? null : `HTTP ${res.status}` };
  } catch (e) {
    return { status: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

let running = false;

export async function deliverWebhooks() {
  if (running) return;
  running = true;
  try {
    const db = createAdminClient();
    const { data: due } = await db
      .from('webhook_deliveries')
      .select('id, tenant_id, endpoint_id, event, ref, attempts, endpoint:webhook_endpoints(id, url, secret, is_active, failure_streak)')
      .eq('status', 'pending')
      .lte('next_attempt_at', new Date().toISOString())
      .order('created_at')
      .limit(50);

    for (const d of (due ?? []) as any[]) {
      const ep = d.endpoint;
      if (!ep || !ep.is_active) {
        await db.from('webhook_deliveries').update({ status: 'failed', error: "Manzil o'chirilgan" }).eq('id', d.id);
        continue;
      }
      const data = await buildData(d.tenant_id, d.event, d.ref);
      if (data == null) {
        await db.from('webhook_deliveries').update({ status: 'failed', error: "Ma'lumot topilmadi" }).eq('id', d.id);
        continue;
      }
      const r = await postWebhook(ep.url, ep.secret, d.id, d.event, data);
      const attempts = d.attempts + 1;
      const ok = r.status >= 200 && r.status < 300;
      const now = new Date();
      await db
        .from('webhook_deliveries')
        .update(
          ok
            ? { status: 'sent', attempts, response_status: r.status, error: null, sent_at: now.toISOString() }
            : {
                status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
                attempts,
                response_status: r.status || null,
                error: r.error,
                next_attempt_at: new Date(now.getTime() + (BACKOFF_MIN[attempts - 1] ?? 1440) * 60_000).toISOString(),
              }
        )
        .eq('id', d.id);
      const streak = ok ? 0 : (ep.failure_streak ?? 0) + 1;
      ep.failure_streak = streak;
      await db
        .from('webhook_endpoints')
        .update({
          failure_streak: streak,
          last_status: r.status || null,
          last_error: ok ? null : r.error,
          last_sent_at: now.toISOString(),
          ...(streak >= DISABLE_AFTER ? { is_active: false } : {}),
        })
        .eq('id', ep.id);
    }
  } catch (e) {
    console.error('[webhooks]', e instanceof Error ? e.message : e);
  } finally {
    running = false;
  }
}

/** Eski yozuvlarni tozalash: yuborilgan webhooklar 7 kun, API jurnali 30 kun. */
export async function cleanupApiLogs() {
  const db = createAdminClient();
  const day = 86_400_000;
  await db.from('webhook_deliveries').delete().neq('status', 'pending').lt('created_at', new Date(Date.now() - 7 * day).toISOString());
  await db.from('api_request_logs').delete().lt('created_at', new Date(Date.now() - 30 * day).toISOString());
}
