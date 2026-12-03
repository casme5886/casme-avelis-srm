// Do'kon turlari — mijoz mini-ilovasida do'konlarni ajratish (filtr) uchun.
export const STORE_CATEGORIES = [
  { id: 'cosmetics', emoji: '💄', uz: 'Kosmetika', ru: 'Косметика' },
  { id: 'clothing', emoji: '👗', uz: 'Kiyim', ru: 'Одежда' },
  { id: 'shoes', emoji: '👟', uz: 'Poyabzal', ru: 'Обувь' },
  { id: 'kids', emoji: '🧸', uz: 'Bolalar uchun', ru: 'Для детей' },
  { id: 'food', emoji: '🛒', uz: 'Oziq-ovqat', ru: 'Продукты' },
  { id: 'electronics', emoji: '📱', uz: 'Elektronika', ru: 'Электроника' },
  { id: 'home', emoji: '🏠', uz: "Uy-ro'zg'or", ru: 'Товары для дома' },
  { id: 'pharmacy', emoji: '💊', uz: 'Dorixona', ru: 'Аптека' },
  { id: 'accessories', emoji: '👜', uz: 'Aksessuarlar', ru: 'Аксессуары' },
  { id: 'gifts', emoji: '🎁', uz: "Sovg'alar", ru: 'Подарки' },
  { id: 'other', emoji: '🏪', uz: 'Boshqa', ru: 'Другое' },
] as const;

export type StoreCategoryId = (typeof STORE_CATEGORIES)[number]['id'];
export const STORE_CATEGORY_IDS = STORE_CATEGORIES.map((c) => c.id) as string[];
export const storeCategory = (id: string | null | undefined) => STORE_CATEGORIES.find((c) => c.id === id) ?? null;
