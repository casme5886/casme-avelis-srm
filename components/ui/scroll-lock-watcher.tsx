'use client';

import { useEffect } from 'react';

/**
 * Har qanday oyna/varaq (to'liq ekranli `fixed inset-0` qatlam) ochiq
 * turganda orqadagi sahifa qimirlamasin: <html> ga `scroll-locked`
 * klassi qo'shiladi (uslublar globals.css'da). Bitta joyda — barcha
 * modal, skaner, varaq va pastdan chiqadigan oynalar uchun.
 */
export function ScrollLockWatcher() {
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    const check = () => {
      raf = 0;
      const open = !!document.querySelector('.fixed.inset-0:not([data-no-scroll-lock])');
      root.classList.toggle('scroll-locked', open);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    check();
    return () => {
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
      root.classList.remove('scroll-locked');
    };
  }, []);
  return null;
}
