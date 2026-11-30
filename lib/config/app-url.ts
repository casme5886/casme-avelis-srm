/** Ilovaning ochiq manzili (Telegram bot, Mini App, havolalar uchun). */
export function appUrl(): string {
  return (process.env.APP_URL || 'https://app.merko.uz').replace(/\/$/, '');
}
