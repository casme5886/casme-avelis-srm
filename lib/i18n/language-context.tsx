'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { translations, type Language, type TranslationKey } from './translations';

type LanguageContextValue = {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = 'app-language';
// Birinchi marta kirganda — rus tili; tanlangan til brauzerda saqlanadi.
const DEFAULT_LANGUAGE: Language = 'ru';
// Tarjima topilmasa — o'zbekcha (eng to'liq lug'at).
const FALLBACK_LANGUAGE: Language = 'uz';

/**
 * Butun ilova uchun bitta til-provayder — `app/(dashboard)/layout.tsx`
 * ildizida o'ralgan. `useTranslation()` orqali istalgan Client
 * Component tarjima matnini oladi.
 *
 * ⚠️ Hydratsiya nomuvofiqligining oldini olish uchun — server har doim
 * standart tilni (`uz`) chizadi, haqiqiy saqlangan til faqat
 * mount'dan keyin qo'llaniladi (Sidebar collapse holati bilan bir xil
 * naqsh).
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as Language | null;
    if (saved && saved in translations) {
      setLanguageState(saved);
    }
  }, []);

  function setLanguage(lang: Language) {
    setLanguageState(lang);
    localStorage.setItem(STORAGE_KEY, lang);
  }

  function t(key: TranslationKey): string {
    return (translations[language] as Record<string, string>)[key] ?? (translations[FALLBACK_LANGUAGE] as Record<string, string>)[key] ?? key;
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useTranslation() faqat <LanguageProvider> ichida ishlatilishi kerak');
  return ctx;
}
