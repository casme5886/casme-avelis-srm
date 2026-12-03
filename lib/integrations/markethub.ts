import 'server-only';
import { createHash, randomBytes } from 'crypto';

/** MarketHub (Telegram Mini App) — Uzum/Ozon/WB FBS qoldig'ini Merko'dan boshqaradi. */
export const MARKETHUB_BOT = (process.env.MARKETHUB_BOT || 'markethub_uz_bot').replace(/^@/, '');
export const MARKETHUB_APP = 'markethub';
export const CONNECT_TTL_MIN = 10;

export const hashCode = (code: string) => createHash('sha256').update(code).digest('hex');

/** Telegram startapp parametri: faqat [A-Za-z0-9_-], 64 belgigacha. */
export function newConnectCode() {
  return randomBytes(18).toString('base64url'); // 24 belgi
}

export function markethubLink(code: string) {
  return `https://t.me/${MARKETHUB_BOT}?startapp=merko_${code}`;
}
