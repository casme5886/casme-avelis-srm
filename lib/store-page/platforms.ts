// Do'kon sahifasidagi havola turlari (ijtimoiy tarmoqlar va boshqalar).
export const STORE_PLATFORMS = [
  { id: 'telegram', name: 'Telegram', placeholder: '@dokon yoki https://t.me/dokon' },
  { id: 'instagram', name: 'Instagram', placeholder: '@dokon' },
  { id: 'facebook', name: 'Facebook', placeholder: 'https://facebook.com/dokon' },
  { id: 'tiktok', name: 'TikTok', placeholder: '@dokon' },
  { id: 'youtube', name: 'YouTube', placeholder: 'https://youtube.com/@dokon' },
  { id: 'whatsapp', name: 'WhatsApp', placeholder: '+998 90 123 45 67' },
  { id: 'phone', name: 'Telefon', placeholder: '+998 90 123 45 67' },
  { id: 'website', name: 'Sayt', placeholder: 'https://dokon.uz' },
  { id: 'uzum', name: 'Uzum Market', placeholder: 'https://uzum.uz/shop/...' },
  { id: 'yandex', name: 'Yandex Market', placeholder: 'https://market.yandex.uz/...' },
  { id: 'location', name: 'Manzil (xarita)', placeholder: 'Google yoki Yandex xarita havolasi' },
  { id: 'other', name: 'Boshqa havola', placeholder: 'https://...' },
] as const;

export type StorePlatformId = (typeof STORE_PLATFORMS)[number]['id'];
export type StoreLink = { platform: StorePlatformId; url: string; label?: string };

/** Foydalanuvchi kiritgan qiymatni to'liq havolaga aylantiradi (@user → https://t.me/user va h.k.). */
export function normalizeStoreUrl(platform: string, raw: string): string | null {
  const v = (raw ?? '').trim();
  if (!v) return null;
  const handle = v.replace(/^@/, '');
  const digits = v.replace(/\D/g, '');
  const isUrl = /^https?:\/\//i.test(v);
  switch (platform) {
    case 'telegram':
      return isUrl ? v : `https://t.me/${handle}`;
    case 'instagram':
      return isUrl ? v : `https://instagram.com/${handle}`;
    case 'tiktok':
      return isUrl ? v : `https://www.tiktok.com/@${handle}`;
    case 'facebook':
      return isUrl ? v : `https://facebook.com/${handle}`;
    case 'youtube':
      return isUrl ? v : `https://youtube.com/@${handle}`;
    case 'whatsapp':
      return isUrl ? v : digits.length >= 9 ? `https://wa.me/${digits}` : null;
    case 'phone':
      return digits.length >= 9 ? `tel:+${digits}` : null;
    default:
      if (isUrl) return v;
      if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(v)) return `https://${v}`;
      return null;
  }
}

/** Google/Yandex havolasidan koordinata ajratib olishga urinish. */
export function coordsFromMapUrl(url?: string | null): { lat: number; lng: number } | null {
  if (!url) return null;
  const at = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || url.match(/[?&](?:q|query|ll)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i);
  if (at) {
    let a = Number(at[1]);
    let b = Number(at[2]);
    // Yandex ll=lng,lat
    if (/yandex/i.test(url) && /[?&]ll=/i.test(url)) [a, b] = [b, a];
    if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { lat: a, lng: b };
  }
  return null;
}
