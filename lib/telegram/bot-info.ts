import 'server-only';

let cached: string | null = null;

/** Botning @username'i (getMe orqali, keshlanadi). */
export async function getBotUsername(): Promise<string | null> {
  if (cached) return cached;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, { cache: 'no-store' });
    const j = (await r.json()) as { ok: boolean; result?: { username?: string } };
    cached = j.ok ? (j.result?.username ?? null) : null;
  } catch {
    cached = null;
  }
  return cached;
}
