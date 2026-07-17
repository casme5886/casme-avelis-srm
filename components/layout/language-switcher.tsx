'use client';

import { Languages } from 'lucide-react';
import { Dropdown } from '@/components/ui/dropdown';
import { useTranslation } from '@/lib/i18n/language-context';
import { LANGUAGE_LABELS, type Language } from '@/lib/i18n/translations';

const LANGUAGES: Language[] = ['uz', 'ru', 'en'];

export function LanguageSwitcher() {
  const { language, setLanguage } = useTranslation();

  return (
    <Dropdown
      align="right"
      trigger={
        <span
          className="flex h-9 w-9 items-center justify-center rounded-lg text-warm-gray transition-colors hover:bg-ink/5 hover:text-ink"
          aria-label="Til / Язык / Language"
        >
          <Languages size={18} />
        </span>
      }
      items={LANGUAGES.map((lang) => ({
        label: LANGUAGE_LABELS[lang] + (lang === language ? ' ✓' : ''),
        onClick: () => setLanguage(lang),
      }))}
    />
  );
}
