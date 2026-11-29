/** Biznes nomidan subdomen: "Lola Kosmetika" → "lola-kosmetika". */
export function slugify(name: string): string {
  const map: Record<string, string> = { "o'": 'o', "g'": 'g', 'ʻ': '', 'ʼ': '' };
  let s = name.toLowerCase();
  for (const [k, v] of Object.entries(map)) s = s.split(k).join(v);
  const cyr: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
    р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
  };
  s = s.replace(/[а-яёўқғҳ]/g, (c) => cyr[c] ?? '');
  return s
    .replace(/[`'’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
}
