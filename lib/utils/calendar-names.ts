// Oy va hafta kunlari nomlari — brauzerlar o'zbek tilini to'liq bilmaydi
// ("2026 M11" kabi chiqaradi), shuning uchun nomlar shu yerda yozilgan.

export type Lang = 'uz' | 'ru' | 'en';

export const MONTHS: Record<Lang, string[]> = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** Qaratqich kelishigidagi oy nomlari ("28-noyabr", "28 ноября"). */
export const MONTHS_GENITIVE: Record<Lang, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: MONTHS.en,
};

/** Dushanbadan boshlab qisqa nomlar. */
export const WEEKDAYS_SHORT: Record<Lang, string[]> = {
  uz: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
};

/** Yakshanbadan boshlab to'liq nomlar (Date.getDay() tartibida). */
export const WEEKDAYS_LONG: Record<Lang, string[]> = {
  uz: ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'],
  ru: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

/** "Shanba, 28-noyabr 2026" / "Суббота, 28 ноября 2026" / "Saturday, November 28, 2026" */
export function longDateLabel(d: Date, lang: Lang): string {
  const wd = WEEKDAYS_LONG[lang][d.getDay()];
  const m = MONTHS_GENITIVE[lang][d.getMonth()];
  if (lang === 'uz') return `${wd}, ${d.getDate()}-${m} ${d.getFullYear()}`;
  if (lang === 'ru') return `${wd}, ${d.getDate()} ${m} ${d.getFullYear()}`;
  return `${wd}, ${m} ${d.getDate()}, ${d.getFullYear()}`;
}
