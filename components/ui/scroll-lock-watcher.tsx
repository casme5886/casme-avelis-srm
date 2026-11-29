'use client';

import { useEffect } from 'react';

/**
 * Har qanday oyna/varaq (to'liq ekranli `fixed inset-0` qatlam) ochiq
 * turganda orqadagi sahifa qimirlamasin: <html> ga `scroll-locked`
 * klassi qo'shiladi (uslublar globals.css'da).
 *
 * MUHIM: body `position: fixed` bo'lganda brauzer sahifani tepaga
 * qaytarib yuboradi. Shuning uchun qulflashdan oldin joriy aylantirish
 * joyini eslab, body'ni shuncha yuqoriga suramiz va oyna yopilganda
 * aynan o'sha joyni tiklaymiz — sahifa joyidan qimirlamaydi.
 */
export function ScrollLockWatcher() {
  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    let raf = 0;
    let locked = false;
    let savedY = 0;

    const lock = () => {
      savedY = window.scrollY || root.scrollTop || 0;
      body.style.top = `-${savedY}px`;
      root.classList.add('scroll-locked');
      locked = true;
    };
    const unlock = () => {
      root.classList.remove('scroll-locked');
      body.style.top = '';
      // Silliq aylantirish yoqilgan bo'lsa ham — darhol joyiga.
      const prev = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, savedY);
      root.style.scrollBehavior = prev;
      locked = false;
    };

    const check = () => {
      raf = 0;
      const open = !!document.querySelector('.fixed.inset-0:not([data-no-scroll-lock])');
      if (open && !locked) lock();
      else if (!open && locked) unlock();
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
      if (locked) unlock();
    };
  }, []);
  return null;
}
