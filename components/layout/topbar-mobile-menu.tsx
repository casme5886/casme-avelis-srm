'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Languages, Moon, Sun } from 'lucide-react';
import { Dropdown } from '@/components/ui/dropdown';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/lib/i18n/language-context';
import { LANGUAGE_LABELS, type Language } from '@/lib/i18n/translations';

const LANGUAGES: Language[] = ['uz', 'ru', 'en'];

/**
 * Mobilda (sm dan kichik) til, mavzu va bildirishnomalar — uchta alohida
 * ikonka o'rniga bitta "..." tugmasi ostiga yig'ilgan. Desktopda
 * `Topbar`dagi alohida `LanguageSwitcher` / `ThemeToggle` / qo'ng'iroq
 * tugmasi ko'rinishda qoladi — CSV/Excel/Print eksport tugmalarida
 * qo'llanilgan uslub bilan bir xil (ExportButtons komponentiga qarang).
 */
export function TopbarMobileMenu({ unreadCount }: { unreadCount: number }) {
  const { language, setLanguage, t } = useTranslation();
  const router = useRouter();

  // Hydratsiya nomuvofiqligining oldini olish uchun — mount bo'lgunga
  // qadar dark-mode holatini bilmaymiz (ThemeToggle'dagi bilan bir xil naqsh).
  const [mounted, setMounted] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggleTheme() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
  }

  if (!mounted) {
    return <div className="h-9 w-9 sm:hidden" aria-hidden="true" />;
  }

  return (
    <div className="sm:hidden">
      <Dropdown
        align="right"
        trigger={
          <span
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-warm-gray transition-colors hover:bg-ink/5 hover:text-ink"
            aria-label={t('notifications')}
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <Badge tone="accent" className="absolute right-0.5 top-0.5 min-w-[1.1rem] justify-center px-1">
                {unreadCount}
              </Badge>
            )}
          </span>
        }
        items={[
          {
            label: unreadCount > 0 ? `${t('notifications')} (${unreadCount})` : t('notifications'),
            icon: <Bell size={15} />,
            onClick: () => router.push('/notifications'),
          },
          {
            label: isDark ? t('theme_switch_light') : t('theme_switch_dark'),
            icon: isDark ? <Sun size={15} /> : <Moon size={15} />,
            onClick: toggleTheme,
          },
          ...LANGUAGES.map((lang) => ({
            label: LANGUAGE_LABELS[lang] + (lang === language ? ' ✓' : ''),
            icon: <Languages size={15} />,
            onClick: () => setLanguage(lang),
          })),
        ]}
      />
    </div>
  );
}
