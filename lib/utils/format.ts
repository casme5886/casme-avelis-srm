/**
 * ✅ MUHIM: bu fayldagi funksiyalar `Intl`/`toLocaleString()`ga ATAYLAB
 * bog'liq EMAS.
 *
 * SABAB (haqiqiy production xato): `Number.prototype.toLocaleString('uz-UZ')`
 * server (Node.js) va brauzer orasida turlicha natija berishi mumkin —
 * chunki ularning ICU/CLDR ma'lumotlari bir-biridan farq qiladi (server
 * "140 000" bo'shliq bilan, brauzer "140,000" vergul bilan formatlashi
 * kuzatildi). Next.js'da bu server-render va client-render bir xil
 * bo'lishini talab qiladi ("hydration") — natija farq qilsa, aniq shu
 * "Text content did not match" xatosi chiqadi.
 *
 * Yechim: sonlarni va sanalarni QO'LDA, hech qanday tashqi til/mintaqa
 * ma'lumotiga tayanmasdan formatlash — shunda server va brauzer HAR DOIM
 * bir xil natija beradi.
 */

/** Sonni "140,000" yoki "140,000.50" ko'rinishida formatlaydi (ming
 * ajratuvchi — vergul). Butun sonlarda ".00" ko'rsatilmaydi. */
export function formatNumber(value: number | string | null | undefined): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';

  const isNegative = num < 0;
  const abs = Math.abs(num);
  const fixed = abs.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const result = decPart === '00' ? withCommas : `${withCommas}.${decPart}`;

  return isNegative ? `-${result}` : result;
}

/** Sanani "13.07.2026" ko'rinishida formatlaydi. */
export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

/** Sana va vaqtni "13.07.2026 10:23" ko'rinishida formatlaydi. */
export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';

  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${formatDate(d)} ${hours}:${minutes}`;
}
