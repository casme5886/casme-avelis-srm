'use client';

import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

/**
 * Dark/Light mode almashtirish. `app/layout.tsx`dagi FOUC-oldini olish
 * skripti bilan birga ishlaydi — bu komponent faqat foydalanuvchi
 * TANLOVINI localStorage'ga yozadi va `<html>` klassini yangilaydi.
 */
export function ThemeToggle() {
  // Hydratsiya nomuvofiqligining oldini olish uchun — mount bo'lgunga
  // qadar HECH NARSA render qilmaymiz (server har doim "light" deb
  // bilib chizadi, lekin haqiqiy holat faqat client'da ma'lum).
  const [mounted, setMounted] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
  }

  if (!mounted) {
    return <div className="h-9 w-9" aria-hidden="true" />;
  }

  return (
    <button
      onClick={toggle}
      aria-label={isDark ? 'Yorug\' rejimga o\'tish' : 'Qorong\'i rejimga o\'tish'}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-warm-gray transition-colors hover:bg-ink/5 hover:text-ink"
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
