// Xodimlar endi EMAIL emas, TELEFON RAQAMI orqali tizimga kiradi.
// Supabase Auth loyihada faqat email-asosli autentifikatsiya yoqilgan
// (SMS/telefon provayderi ulanmagan), shuning uchun bu yerda telefon
// raqamini Supabase Auth uchun "sintetik" (haqiqiy pochta jo'natilmaydigan)
// email manziliga aylantiramiz. Foydalanuvchi HAR DOIM faqat telefon
// raqamini kiritadi — bu email hech qayerda ko'rsatilmaydi.

/** Telefon raqamidan faqat raqamlarni qoldiradi (+, bo'sh joy va h.k. olib tashlanadi). */
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** Telefon raqami "kirish uchun yaroqli" formatda ekanini tekshiradi (kamida 9 ta raqam). */
export function isValidLoginPhone(phone: string): boolean {
  const digits = normalizePhone(phone);
  return digits.length >= 9 && digits.length <= 15;
}

/**
 * Telefon raqamini Supabase Auth uchun ichki (sintetik) email manziliga
 * aylantiradi. Bu manzilga hech qachon haqiqiy xat yuborilmaydi —
 * faqat parol orqali autentifikatsiya identifikatori sifatida ishlatiladi.
 */
export function phoneToAuthEmail(phone: string): string {
  let d = normalizePhone(phone);
  // O'zbekiston raqami 9 xonali yozilgan bo'lsa — har doim 998 bilan (kirish formasi ham shunday yuboradi).
  if (d.length === 9) d = '998' + d;
  return `tel${d}@ichki.merko.local`;
}

/** Eski hisoblar uchun: 998'siz yaratilgan sintetik email varianti (bo'lmasa null). */
export function legacyAuthEmail(phone: string): string | null {
  const d = normalizePhone(phone);
  return d.length === 12 && d.startsWith('998') ? `tel${d.slice(3)}@ichki.merko.local` : null;
}

/**
 * Kirish formasiga kiritilgan qiymatni Supabase'ga yuboriladigan email'ga
 * aylantiradi: agar foydalanuvchi "@" belgisi bilan haqiqiy email kiritsa
 * (masalan, hali telefon-kirishga o'tkazilmagan eski hisoblar uchun),
 * o'zi email sifatida ishlatiladi; aks holda telefon raqami deb qabul
 * qilinadi va sintetik email'ga aylantiriladi.
 */
export function loginInputToAuthEmail(input: string): string {
  const trimmed = input.trim();
  if (trimmed.includes('@')) return trimmed;
  return phoneToAuthEmail(trimmed);
}
