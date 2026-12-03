'use client';

import { useEffect } from 'react';

/**
 * Telefon klaviaturasida "Enter" tugmasi o'rniga ✓ (tayyor) belgisi chiqadi —
 * barcha matn maydonlarida (qidiruv ham). Qidiruv maydonida ✓ bosilsa — klaviatura yopiladi.
 */
const TEXT_INPUTS =
  'input:not([enterkeyhint]):not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]):not([type=date]):not([type=time]):not([type=datetime-local]):not([type=month]):not([type=submit]):not([type=button])';

function isSearch(el: HTMLInputElement) {
  return el.type === 'search' || el.inputMode === 'search' || el.getAttribute('role') === 'searchbox';
}

export function KeyboardDone() {
  useEffect(() => {
    const apply = (root: ParentNode) => {
      root.querySelectorAll<HTMLInputElement>(TEXT_INPUTS).forEach((el) => el.setAttribute('enterkeyhint', 'done'));
      // Qidiruv maydonlari ham ✓ bilan (ba'zilarida "search" yozilgan bo'lishi mumkin)
      root
        .querySelectorAll<HTMLInputElement>('input[type=search][enterkeyhint=search], input[inputmode=search][enterkeyhint=search]')
        .forEach((el) => el.setAttribute('enterkeyhint', 'done'));
    };
    apply(document);
    let queued = false;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        apply(document);
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      const el = e.target as HTMLElement | null;
      if (!(el instanceof HTMLInputElement) || !isSearch(el)) return;
      // Faqat sensorli ekranlarda: kompyuterda (USB skaner Enter yuboradi) fokus qolsin.
      if (!window.matchMedia('(pointer: coarse)').matches) return;
      setTimeout(() => el.blur(), 0);
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      mo.disconnect();
      document.removeEventListener('keydown', onKey, true);
    };
  }, []);
  return null;
}
