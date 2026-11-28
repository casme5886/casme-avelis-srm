// Tariflar va yoqib/o'chiriladigan modullar (bosh admin paneli va menyu uchun).

export const PLANS = [
  { name: 'Start', maxStores: 1 },
  { name: 'Biznes', maxStores: 3 },
  { name: 'Pro', maxStores: 10 },
] as const;

/** Yoqib/o'chirsa bo'ladigan modullar (yo'q bo'lsa — yoqilgan hisoblanadi). */
export const MODULES = [
  { key: 'promotions', label: 'Promo va aksiyalar' },
  { key: 'gift_cards', label: 'Sovg\'a kartalari' },
  { key: 'loyalty', label: 'Bonus va mijoz darajalari' },
  { key: 'accounting', label: 'Buxgalteriya' },
  { key: 'online_orders', label: 'Onlayn buyurtmalar' },
  { key: 'telegram', label: 'Telegram bot' },
] as const;

