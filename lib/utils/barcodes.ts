/** Mahsulotning asosiy va qo'shimcha shtrix-kodlari (bir mahsulotda bir nechta kod bo'lishi mumkin) */
export type WithBarcodes = { barcode?: string | null; extra_barcodes?: string[] | null };

export function allBarcodes(p: WithBarcodes): string[] {
  return [p.barcode, ...(p.extra_barcodes ?? [])].filter((x): x is string => !!x && !!x.trim());
}

/** Solishtirish uchun: bo'sh joy/tire olib tashlanadi, raqamli kodda boshidagi nollar e'tiborga olinmaydi
 *  (UPC-A «012345…» va EAN-13 «0012345…» bir xil tovar) */
export function normBarcode(code: string | null | undefined): string {
  const c = String(code ?? '').trim().replace(/[\s-]/g, '').toUpperCase();
  return /^\d+$/.test(c) ? c.replace(/^0+(?=\d)/, '') : c;
}

export function matchesBarcode(p: WithBarcodes, code: string): boolean {
  const c = normBarcode(code);
  if (!c) return false;
  return normBarcode(p.barcode) === c || (p.extra_barcodes ?? []).some((x) => normBarcode(x) === c);
}

/** EAN-8 / UPC-A / EAN-13 nazorat raqami to'g'rimi — kamera noto'g'ri o'qigan kodni ajratish uchun */
export function isValidRetailBarcode(code: string): boolean {
  const c = code.trim();
  if (!/^\d+$/.test(c) || ![8, 12, 13].includes(c.length)) return true; // boshqa formatlarni tekshirmaymiz
  const d = c.split('').map(Number);
  const check = d.pop()!;
  let sum = 0;
  for (let i = d.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += d[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

/** Kiritilgan kodlarni tozalaydi: bo'sh joysiz, takrorsiz, asosiy kod bilan bir xil bo'lmasin */
export function cleanExtraBarcodes(list: unknown, main?: string | null): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const x of list) {
    const s = String(x ?? '').trim().slice(0, 64);
    if (s && s !== (main ?? '').trim() && !out.includes(s)) out.push(s);
  }
  return out.slice(0, 20);
}
