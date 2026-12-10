/**
 * 📞 Telefon raqamini yozayotganda formatlash — hamma davlatlar uchun.
 *   «998999999999»  → «+998 99 999 99 99»
 *   «901234567»     → «+998 90 123 45 67» (kod yozilmasa — O'zbekiston)
 *   «+79161234567»  → «+7 916 123 45 67»
 * Har davlat uchun raqamlar soni cheklangan (libphonenumber ma'lumotlari): ortiqcha
 * raqam yozib bo'lmaydi. Noma'lum kod — 3 tadan guruhlanadi, jami 15 raqamgacha.
 */

import { AsYouType, validatePhoneNumberLength } from 'libphonenumber-js/min';

/** «+998999…» — kod yozilmagan qisqa raqam O'zbekistonniki deb olinadi; ortiqcha raqamlar kesiladi. */
function normDigits(raw: string): { d: string; plus: boolean } {
  const s = String(raw ?? '');
  let d = s.replace(/\D/g, '');
  const plus = s.trim().startsWith('+');
  if (d && !plus && d.length <= 9 && !d.startsWith('998')) d = `998${d}`;
  d = d.slice(0, 15);
  // Davlatning raqam uzunligidan oshmasin (har davlat uchun o'z chegarasi)
  while (d.length > 4) {
    const r = validatePhoneNumberLength(`+${d}`);
    if (r === undefined || r === 'TOO_SHORT' || r === 'INVALID_COUNTRY' || r === 'NOT_A_NUMBER') break;
    // Yana 1–3 raqam yozilsa to'g'ri raqam bo'lishi mumkinmi? Bo'lsa — yozishda davom etyapti
    if (r === 'INVALID_LENGTH' && [1, 2, 3].some((k) => validatePhoneNumberLength(`+${d}${'0'.repeat(k)}`) === undefined)) break;
    d = d.slice(0, -1);
  }
  return { d, plus };
}

/** Faqat raqamlar, «+» bilan: «+998999999999». Bo'sh bo'lsa — ''. */
export function phoneE164(raw: string): string {
  const { d } = normDigits(raw);
  return d ? `+${d}` : '';
}

/** Yozilayotgan qiymatni chiroyli ko'rinishga keltiradi: «+998 99 999 99 99». */
export function formatPhoneInput(raw: string): string {
  const { d, plus } = normDigits(raw);
  if (!d) return plus ? '+' : '';
  const out = new AsYouType().input(`+${d}`);
  // Kutubxona bilmagan kod — 3 tadan guruhlaymiz
  if (!/\s/.test(out) && d.length > 4) return `+${d.slice(0, 3)} ${d.slice(3).replace(/(\d{3})(?=\d)/g, '$1 ')}`;
  return out;
}

/** Raqam to'liq yozilganmi (davlat uzunligiga ko'ra). */
export function isPhoneComplete(raw: string): boolean {
  const e = phoneE164(raw);
  return !!e && validatePhoneNumberLength(e) === undefined;
}

/** Uncontrolled <input> uchun: yozayotganda o'z joyida formatlaydi. */
export function formatPhoneOnInput(e: { currentTarget: HTMLInputElement }) {
  const el = e.currentTarget;
  const next = formatPhoneInput(el.value);
  if (next !== el.value) el.value = next;
}

/** Saqlashdan oldin: bo'sh joy, qavs, chiziqchalarni olib tashlaydi («+998 90 …» → «+99890…»). */
export function stripPhone(v: unknown): string {
  return String(v ?? '').replace(/[\s()\-.]/g, '');
}
