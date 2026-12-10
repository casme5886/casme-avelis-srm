/** 🚕 Yetkazish uchun taksi xizmatlari: to'lov turiga qarab tavsiya. */
export type TaxiService = { name: string; phone: string };
export type TaxiConfig = { card: TaxiService; cash: TaxiService };

/** O'zbekistondagi taksi xizmatlari (tanlash ro'yxati). */
export const UZ_TAXIS = ['Yandex Go', 'MyTaxi', 'Uklon', 'Millennium taxi', 'Fasten', 'WB Taxi', 'inDrive', 'Biznes Taxi 1064', 'Royal Taxi'] as const;

export const DEFAULT_TAXI: TaxiConfig = {
  card: { name: 'Yandex Go', phone: '' },
  cash: { name: 'Millennium taxi', phone: '' },
};

export function normTaxi(v: unknown): TaxiConfig {
  const o = (v ?? {}) as Partial<Record<'card' | 'cash', Partial<TaxiService>>>;
  const one = (k: 'card' | 'cash'): TaxiService => ({
    name: String(o[k]?.name ?? '').trim().slice(0, 40) || DEFAULT_TAXI[k].name,
    phone: String(o[k]?.phone ?? '').replace(/[^\d+]/g, '').slice(0, 16),
  });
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
