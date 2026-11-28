// Mavzu (kunduzgi / tungi / tizimga qarab) — bitta joyda boshqariladi.
// Birinchi marta kirgan foydalanuvchida KUNDUZGI rejim tanlangan bo'ladi.

export type ThemePref = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'theme';
export const DEFAULT_THEME: ThemePref = 'light';

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {}
  return DEFAULT_THEME;
}

function systemIsDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyThemePref(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && systemIsDark());
  document.documentElement.classList.toggle('dark', dark);
}

export function setThemePref(pref: ThemePref) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {}
  applyThemePref(pref);
  window.dispatchEvent(new CustomEvent('themepref', { detail: pref }));
}

/**
 * <head>dagi skript: React yuklanishidan oldin mavzuni qo'yadi (miltillash bo'lmasin)
 * va "tizimga qarab" tanlanganda qurilma mavzusi o'zgarsa, darhol moslashadi.
 */
export const THEME_INIT_SCRIPT = `
try {
  var apply = function () {
    var t = localStorage.getItem('${THEME_STORAGE_KEY}');
    if (t !== 'light' && t !== 'dark' && t !== 'system') t = '${DEFAULT_THEME}';
    var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  };
  apply();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply);
} catch (e) {}
`;
