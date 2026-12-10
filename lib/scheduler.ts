import { appUrl } from '@/lib/config/app-url';
/**
 * Ichki rejalashtiruvchi — Vercel Cron o'rniga (o'z serverimizda).
 * Server ishga tushganda (instrumentation.ts) bir marta yoqiladi va har
 * daqiqada vaqtni tekshiradi. Vazifalar odatdagi /api/cron/* manzillari
 * orqali chaqiriladi — ularning mantiqi o'zgarmaydi.
 *
 * CRON_SECRET o'rnatilmagan bo'lsa, ishga tushishda tasodifiy maxfiy
 * kalit yaratiladi (tashqaridan hech kim cron'ni chaqira olmaydi —
 * "Bearer undefined" bilan ham).
 *
 * Kuzatuv: har 5 daqiqada baza va ombor (storage) tekshiriladi; ishlamay
 * qolsa yoki qayta tiklansa — adminlarga Telegram xabari boradi.
 */

type Job = { path: string; minute: number; hour: number }; // UTC

const JOBS: Job[] = [
  { path: '/api/cron/low-stock', minute: 0, hour: 6 },
  { path: '/api/cron/expiring-batches', minute: 30, hour: 6 },
  { path: '/api/cron/storage-cleanup', minute: 0, hour: 3 },
  { path: '/api/cron/telegram-daily-report', minute: 0, hour: 18 },
  { path: '/api/cron/debt-reminder', minute: 0, hour: 9 },
  { path: '/api/cron/telegram-retry', minute: 0, hour: 12 },
  { path: '/api/cron/subscription-reminder', minute: 0, hour: 5 }, // 10:00 Toshkent
];

const g = globalThis as unknown as { __merkoScheduler?: boolean };

function base() {
  return `http://127.0.0.1:${process.env.PORT || 3000}`;
}

async function runJob(path: string) {
  try {
    const res = await fetch(base() + path, {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      cache: 'no-store',
    });
    console.log(`[cron] ${path} → ${res.status}`);
  } catch (e) {
    console.error(`[cron] ${path} xato:`, e instanceof Error ? e.message : e);
  }
}

// ------------------------------------------------------------- kuzatuv
let healthy = true;
let failStreak = 0;

async function checkHealth(): Promise<string | null> {
  const url = (process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const ctl = AbortSignal.timeout(10_000);
  try {
    const db = await fetch(`${url}/rest/v1/company_settings?select=id&limit=1`, { headers, signal: ctl, cache: 'no-store' });
    if (!db.ok) return `Baza javob bermayapti (HTTP ${db.status})`;
    const st = await fetch(`${url}/storage/v1/bucket`, { headers, signal: AbortSignal.timeout(10_000), cache: 'no-store' });
    if (!st.ok) return `Fayl ombori javob bermayapti (HTTP ${st.status})`;
    return null;
  } catch (e) {
    return `Bazaga ulanib bo'lmadi: ${e instanceof Error ? e.message : String(e)}`;
  }
}

async function alertAdmins(text: string) {
  try {
    const { notifyAdmins } = await import('./telegram/notify');
    await notifyAdmins(text);
  } catch (e) {
    console.error('[monitor] Telegram xatosi:', e instanceof Error ? e.message : e);
  }
}

async function monitorTick() {
  const problem = await checkHealth();
  if (problem) {
    failStreak++;
    console.error('[monitor]', problem);
    // Bir martalik uzilishga xabar yubormaymiz — ketma-ket 2 marta (≈10 daqiqa).
    if (healthy && failStreak >= 2) {
      healthy = false;
      await alertAdmins(`🔴 Merko: muammo\n${problem}\n\nTekshirib ko'ring: Coolify → srm-supabase.`);
    }
  } else {
    if (!healthy) await alertAdmins('🟢 Merko: hammasi yana ishlayapti.');
    healthy = true;
    failStreak = 0;
  }
}

/**
 * Telegram bot: faqat TELEGRAM_BOT_TOKEN kiritilsa kifoya — webhook maxfiy
 * kaliti tokendan hosil qilinadi va webhook ishga tushganda avtomatik
 * ulanadi (https://<APP_URL>/api/webhooks/telegram).
 */
async function ensureTelegramWebhook() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  try {
    if (!process.env.TELEGRAM_WEBHOOK_SECRET) {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode('merko-webhook:' + token));
      process.env.TELEGRAM_WEBHOOK_SECRET = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
    }
    const base = appUrl();
    const { setTelegramWebhook } = await import('./telegram/client');
    const r: any = await setTelegramWebhook(`${base}/api/webhooks/telegram`, process.env.TELEGRAM_WEBHOOK_SECRET);
    console.log('[telegram] webhook:', r?.ok ? 'ulandi' : JSON.stringify(r));
  } catch (e) {
    console.error('[telegram] webhook xato:', e instanceof Error ? e.message : e);
  }
}

export function startScheduler() {
  if (g.__merkoScheduler) return;
  g.__merkoScheduler = true;
  if (!process.env.CRON_SECRET) process.env.CRON_SECRET = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');

  let last = '';
  // Webhooklar: har 20 soniyada navbatdagilarni yuboramiz.
  setInterval(() => {
    import('@/lib/api/webhooks')
      .then((m) => m.deliverWebhooks())
      .catch((e) => console.error('[webhooks]', e instanceof Error ? e.message : e));
  }, 20_000);

  setInterval(() => {
    const d = new Date();
    const stamp = `${d.getUTCHours()}:${d.getUTCMinutes()}`;
    if (stamp === last) return;
    last = stamp;
    for (const j of JOBS) {
      if (j.hour === d.getUTCHours() && j.minute === d.getUTCMinutes()) void runJob(j.path);
    }
    if (d.getUTCMinutes() % 5 === 0) void monitorTick();
    // Bot buyurtmalari: bekor qilinganidan 60 daqiqa o'tgach mijoz QR sahifasini yangilash
    import('@/lib/shop-orders/server')
      .then((m) => m.runDueHomeRefreshes())
      .catch((e) => console.error('[shop-home]', e instanceof Error ? e.message : e));
    if (d.getUTCMinutes() === 15) {
      import('@/lib/api/webhooks')
        .then((m) => m.cleanupApiLogs())
        .catch(() => undefined);
    }
  }, 20_000);
  void ensureTelegramWebhook();
  // Migratsiyalar tugashini kutib, eski mijoz tugmalarini olib tashlaymiz.
  setTimeout(() => {
    import('@/lib/telegram/customers')
      .then((m) => m.migrateCustomerKeyboards())
      .catch((e) => console.error('[telegram] keyboard migrate:', e instanceof Error ? e.message : e));
  }, 30_000);
  console.log('[scheduler] ishga tushdi:', JOBS.length, 'ta vazifa + kuzatuv');
}
