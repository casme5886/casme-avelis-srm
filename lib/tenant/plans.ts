// Tariflar va yoqib/o'chiriladigan modullar (bosh admin paneli va menyu uchun).

export const PLANS = [
  { name: 'Start', maxStores: 1, maxTills: 1, maxUsers: 3, price: 149_000 },
  { name: 'Biznes', maxStores: 3, maxTills: 5, maxUsers: 10, price: 299_000 },
  { name: 'Pro', maxStores: 10, maxTills: null, maxUsers: null, price: 549_000 },
] as const;

/** Tarif limitidan ortiq har bir do'kon uchun oylik to'lov. */
export const EXTRA_STORE_PRICE = 99_000;
/** Bepul sinov muddati (kun). */
export const TRIAL_DAYS = 14;
/** Yillik to'lovda necha oy to'lanadi (12 o'rniga). */
export const YEARLY_PAID_MONTHS = 10;

/** Yoqib/o'chirsa bo'ladigan modullar (yo'q bo'lsa — yoqilgan hisoblanadi). */
export const MODULES = [
  { key: 'promotions', label: 'Promo va aksiyalar' },
  { key: 'gift_cards', label: 'Sovg\'a kartalari' },
  { key: 'loyalty', label: 'Bonus va mijoz darajalari' },
  { key: 'accounting', label: 'Buxgalteriya' },
  { key: 'online_orders', label: 'Onlayn buyurtmalar' },
  { key: 'telegram', label: 'Telegram bot' },
] as const;

