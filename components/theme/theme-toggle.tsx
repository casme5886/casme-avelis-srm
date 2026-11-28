'use client';

import { useEffect, useState } from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { Dropdown } from '@/components/ui/dropdown';
import { useTranslation } from '@/lib/i18n/language-context';
import { getThemePref, setThemePref, type ThemePref } from '@/lib/theme/theme';

export const THEME_ICONS: Record<ThemePref, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };
export const THEME_OPTIONS: ThemePref[] = ['light', 'dark', 'system'];

/** Joriy mavzu tanlovini kuzatib boradi (boshqa joyda o'zgarsa ham yangilanadi). */
export function useThemePref(): [ThemePref | null, (p: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref | null>(null);
  useEffect(() => {
    setPref(getThemePref());
    const onChange = (e: Event) => setPref((e as CustomEvent<ThemePref>).detail);
    window.addEventListener('themepref', onChange);
    return () => window.removeEventListener('themepref', onChange);
  }, []);
  return [pref, setThemePref];
}

/** Mavzu tanlash: Kunduzgi / Tungi / Tizimga qarab. */
export function ThemeToggle() {
  const { t } = useTranslation();
  const [pref, choose] = useThemePref();

  // Hydratsiya nomuvofiqligining oldini olish: mount bo'lgunga qadar joy egallab turamiz.
  if (!pref) return <div className="h-9 w-9" aria-hidden="true" />;

  const Icon = THEME_ICONS[pref];
  return (
    <Dropdown
      align="right"
      trigger={
        <span
          aria-label={t('theme_label')}
          title={t('theme_label')}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-warm-gray transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <Icon size={18} />
        </span>
      }
      items={THEME_OPTIONS.map((p) => {
        const I = THEME_ICONS[p];
        return {
          label: t(`theme_${p}` as const) + (p === pref ? ' ✓' : ''),
          icon: <I size={15} />,
          onClick: () => choose(p),
        };
      })}
    />
  );
}
