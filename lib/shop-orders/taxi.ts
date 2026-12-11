/** 🚕 Yetkazish uchun taksi xizmatlari: to'lov turiga qarab bir nechta tanlash mumkin. */
export type TaxiConfig = { card: string[]; cash: string[] };

/** O'zbekistondagi taksi xizmatlari (tanlash ro'yxati). */
export const UZ_TAXIS = ['Yandex Go', 'MyTaxi', 'Uklon', 'Millennium taxi', 'Fasten', 'WB Taxi', 'inDrive', 'Biznes Taxi 1064', 'Royal Taxi'] as const;

export const DEFAULT_TAXI: TaxiConfig = { card: ['Yandex Go'], cash: ['Millennium taxi'] };

/** Eski ko'rinish ({ name }) ham, yangi (['…']) ham qabul qilinadi. */
export function normTaxi(v: unknown): TaxiConfig {
  const o = (v ?? {}) as Record<string, unknown>;
  const one = (k: 'card' | 'cash'): string[] => {
    const raw = o[k];
    const arr = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && 'name' in (raw as object) ? [(raw as { name: unknown }).name] : [];
    const list = [...new Set(arr.map((x) => String(x ?? '').trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
    return list.length || raw !== undefined ? list : DEFAULT_TAXI[k];
  };
  return { card: one('card'), cash: one('cash') };
}

export const isYandex = (name: string) => /yandex|яндекс/i.test(name);

/** Yandex Go ilovasini tayyor marshrut bilan ochadi (do'kon → mijoz). */
export function yandexGoLink(from: { lat: number; lng: number } | null, to: { lat: number; lng: number }) {
  const p = new URLSearchParams({ 'end-lat': String(to.lat), 'end-lon': String(to.lng), ref: 'merko' });
  if (from) {
    p.set('start-lat', String(from.lat));
    p.set('start-lon', String(from.lng));
  }
  return `https://3.redirect.appmetrica.yandex.com/route?${p.toString()}&appmetrica_tracking_id=1178268795219780156`;
}

/**
 * Boshqa taksilar marshrut bilan ochiladigan ochiq havola (deeplink) bermaydi —
 * shuning uchun ilovaning o'zini ochamiz (App Store / Google Play sahifasi; o'rnatilgan
 * bo'lsa «Ochish» tugmasi chiqadi), manzil esa oldindan nusxalanadi.
 */
const TAXI_APPS: Record<string, { ios?: string; android?: string }> = {
  uklon: { ios: '654646098' },
  mytaxi: { ios: '865012817', android: 'com.uznewmax.mytaxi' },
  millennium: { ios: '6472701175' },
  indrive: { ios: '780125801' },
};

export function taxiAppLink(name: string, ua: string): string {
  const key = Object.keys(TAXI_APPS).find((k) => name.toLowerCase().replace(/\s+/g, '').includes(k));
  const app = key ? TAXI_APPS[key] : undefined;
  const q = encodeURIComponent(`${name} taxi`);
  if (/iphone|ipad|ipod|mac os/i.test(ua)) return app?.ios ? `https://apps.apple.com/app/id${app.ios}` : `https://apps.apple.com/search?term=${q}`;
  return app?.android ? `https://play.google.com/store/apps/details?id=${app.android}` : `https://play.google.com/store/search?q=${q}&c=apps`;
}
