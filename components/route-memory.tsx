'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

const KEY = 'merko:last-route';
const FRESH_MS = 30 * 60 * 1000;

/**
 * iPhone ilovani (bosh ekrandagi Merko) kamera yoki boshqa ilovaga o'tganda xotiradan chiqarib yuboradi —
 * qaytganda ilova boshidan (Bosh sahifa) ochiladi va «orqaga qaytib qoldi» bo'lib ko'rinadi.
 * Shu sabab oxirgi ochiq sahifa eslab qolinadi va ilova qayta ishga tushganda o'sha joyga qaytariladi.
 */
export function RouteMemory() {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      if (search.get('source') !== 'pwa') return;
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { url: string; t: number } | null;
      if (saved && saved.url && !saved.url.startsWith('/dashboard') && Date.now() - saved.t < FRESH_MS) {
        router.replace(saved.url);
      }
    } catch {
      /* jim */
    }
    // faqat birinchi yuklanishda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      const q = search.toString();
      if (search.get('source') === 'pwa') return;
      localStorage.setItem(KEY, JSON.stringify({ url: pathname + (q ? `?${q}` : ''), t: Date.now() }));
    } catch {
      /* jim */
    }
  }, [pathname, search]);

  return null;
}
