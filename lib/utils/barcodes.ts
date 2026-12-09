/** Mahsulotning asosiy va qo'shimcha shtrix-kodlari (bir mahsulotda bir nechta kod bo'lishi mumkin) */
export type WithBarcodes = { barcode?: string | null; extra_barcodes?: string[] | null };

export function allBarcodes(p: WithBarcodes): string[] {
  return [p.barcode, ...(p.extra_barcodes ?? [])].filter((x): x is string => !!x && !!x.trim());
}

export function matchesBarcode(p: WithBarcodes, code: string): boolean {
  const c = code.trim();
  if (!c) return false;
  return p.barcode === c || (p.extra_barcodes ?? []).includes(c);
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
