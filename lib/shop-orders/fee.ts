/**
 * 🚚 Yetkazish narxi — mijoz tasdiqlagan joylashuvga qarab.
 * Masofa: do'kon va mijoz orasidagi to'g'ri chiziq × 1.3 (yo'l egriligi), taxminiy.
 * Narx: boshlang'ich narx (birinchi `baseKm` km) + har qo'shimcha km uchun `perKm`.
 * Yaxlitlash — 1 000 so'mga yuqoriga.
 */
export type FeeRule = {
  fee: number;
  baseKm: number;
  perKm: number;
  maxKm: number;
  storeLat: number | null;
  storeLng: number | null;
};

export const ROAD_FACTOR = 1.3;

export function roadKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(bLat - aLat);
  const dLng = r(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h)) * ROAD_FACTOR;
}

export function deliveryQuote(rule: FeeRule, lat: number | null, lng: number | null): { km: number | null; fee: number } | { error: string } {
  const byDistance = rule.perKm > 0 && rule.storeLat != null && rule.storeLng != null;
  if (lat == null || lng == null || rule.storeLat == null || rule.storeLng == null) return { km: null, fee: Math.round(rule.fee) };
  const km = Math.round(roadKm(rule.storeLat, rule.storeLng, lat, lng) * 10) / 10;
  if (rule.maxKm > 0 && km > rule.maxKm) return { error: `Bu manzilga yetkazib bera olmaymiz (~${km} km, ${rule.maxKm} km gacha yetkazamiz). Olib ketishni tanlang.` };
  if (!byDistance) return { km, fee: Math.round(rule.fee) };
  const extra = Math.max(0, km - rule.baseKm);
  const fee = Math.ceil((rule.fee + extra * rule.perKm) / 1000) * 1000;
  return { km, fee };
}
