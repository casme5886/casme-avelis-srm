/**
 * Qisqartirib yozilgan qidiruv: "med jel c" → "Medicube Collagen Jelly Cream".
 * So'rov so'zlarga bo'linadi; HAR BIR so'z mahsulot nomi / SKU / shtrix-kodining
 * istalgan joyida (istalgan tartibda) uchrasa — mahsulot topiladi.
 */
export function normSearch(s: string): string {
  return s.toLowerCase().replace(/[ʻʼ‘’`´]/g, "'").replace(/ё/g, 'е');
}

export function searchTokens(q: string): string[] {
  return normSearch(q).split(/\s+/).filter(Boolean).slice(0, 8);
}

export function matchesTokens(tokens: string[], ...fields: (string | null | undefined)[]): boolean {
  if (!tokens.length) return true;
  const hay = normSearch(fields.filter(Boolean).join(' '));
  return tokens.every((t) => hay.includes(t));
}

/** Bir martalik qulay variant. */
export function matchesQuery(q: string, ...fields: (string | null | undefined)[]): boolean {
  return matchesTokens(searchTokens(q), ...fields);
}

/** PostgREST so'rovi uchun: har bir so'z alohida `.or(...)` (ular o'zaro AND bo'ladi). */
export function tokenOrFilters(q: string, columns: string[]): string[] {
  return searchTokens(q)
    .map((t) => t.replace(/[,()%*\\]/g, ' ').trim())
    .filter(Boolean)
    .map((t) => columns.map((c) => `${c}.ilike.%${t}%`).join(','));
}
