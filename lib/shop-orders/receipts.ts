import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { getR2PublicUrl } from '@/lib/utils/r2-client';

/**
 * 🧾 To'lov cheklari — uy serveridagi (o'zimizning Supabase) yopiq omborda saqlanadi,
 * internetga ochiq havola yo'q. Ko'rish faqat Merko orqali (xodim sessiyasi bilan)
 * yoki Telegram'ga fayl sifatida yuboriladi.
 *
 * Yo'l «sb:<tenant>/<uuid>.jpg» ko'rinishida saqlanadi; eski (R2) cheklar oddiy yo'l bilan qoladi.
 */
const BUCKET = 'shop-receipts';
let bucketReady = false;

async function ensureBucket() {
  if (bucketReady) return;
  const st = createAdminClient().storage;
  const { data } = await st.getBucket(BUCKET);
  if (!data) await st.createBucket(BUCKET, { public: false, fileSizeLimit: 5 * 1024 * 1024 });
  bucketReady = true;
}

export async function saveReceipt(tenantId: string, bytes: Buffer, mime: string): Promise<{ path: string } | { error: string }> {
  try {
    await ensureBucket();
    const ext = mime.split('/')[1] || 'jpg';
    const key = `${tenantId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createAdminClient().storage.from(BUCKET).upload(key, bytes, { contentType: mime, upsert: false });
    if (error) return { error: error.message };
    return { path: `sb:${key}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Chek faylini o'qiydi (uy serveri yoki eski R2). */
export async function readReceipt(path: string): Promise<{ bytes: Buffer; mime: string } | null> {
  try {
    if (path.startsWith('sb:')) {
      const { data } = await createAdminClient().storage.from(BUCKET).download(path.slice(3));
      if (!data) return null;
      return { bytes: Buffer.from(await data.arrayBuffer()), mime: data.type || 'image/jpeg' };
    }
    const r = await fetch(getR2PublicUrl(path));
    if (!r.ok) return null;
    return { bytes: Buffer.from(await r.arrayBuffer()), mime: r.headers.get('content-type') || 'image/jpeg' };
  } catch {
    return null;
  }
}

/** Telegram'ga rasmni fayl sifatida yuboradi (ochiq havola kerak emas). */
export async function sendTelegramPhotoBytes(
  chatId: number,
  file: { bytes: Buffer; mime: string },
  caption?: string,
  replyMarkup?: unknown
): Promise<number | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (caption) {
    form.append('caption', caption);
    form.append('parse_mode', 'HTML');
  }
  if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
  form.append('photo', new Blob([new Uint8Array(file.bytes)], { type: file.mime }), 'chek.jpg');
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: form });
    const j = (await r.json().catch(() => null)) as { result?: { message_id?: number } } | null;
    return j?.result?.message_id ?? null;
  } catch {
    return null;
  }
}
