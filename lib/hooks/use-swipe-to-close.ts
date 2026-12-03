'use client';

import { useRef, type RefObject } from 'react';

/**
 * iOS'dagidek: pastdan chiqqan varaqni (sheet) tepadan pastga tortib yopish.
 *
 * Qaytgan hodisa ishlovchilarini varaqning o'ziga qo'yiladi. Tortish:
 *  - varaq sarlavhasi/ushlagichidan istalgan vaqtda;
 *  - ichidagi ro'yxat eng tepada turganda (scrollTop = 0) ro'yxatdan ham boshlanadi.
 * 120px dan ko'p yoki tez tortilsa — yopiladi, aks holda joyiga qaytadi.
 * Faqat sensorli ekranda (telefon/planshet) ishlaydi.
 */
export function useSwipeToClose(
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  scrollRef?: RefObject<HTMLElement | null>
) {
  const start = useRef<{ y: number; t: number; active: boolean } | null>(null);
  const dy = useRef(0);

  function setOffset(px: number, animate: boolean) {
    const el = panelRef.current;
    if (!el) return;
    el.style.transition = animate ? 'transform 0.25s cubic-bezier(0.32, 0.72, 0, 1)' : 'none';
    el.style.transform = px > 0 ? `translateY(${px}px)` : '';
  }

  function onTouchStart(e: React.TouchEvent) {
    const target = e.target as HTMLElement;
    const scroller = scrollRef?.current;
    const insideScroller = !!scroller && scroller.contains(target);
    // Ro'yxat ichida bo'lsa, faqat u eng tepada turganda tortishni boshlaymiz.
    const canStart = !insideScroller || (scroller?.scrollTop ?? 0) <= 0;
    // Kiritish maydonlari va gorizontal suriladigan qatorlardan boshlanmasin.
    const blocked = target.closest('input, textarea, select, [data-no-swipe]');
    start.current = canStart && !blocked ? { y: e.touches[0].clientY, t: Date.now(), active: false } : null;
    dy.current = 0;
  }

  function onTouchMove(e: React.TouchEvent) {
    const s = start.current;
    if (!s) return;
    const delta = e.touches[0].clientY - s.y;
    if (!s.active) {
      if (delta < 6) {
        if (delta < -6) start.current = null; // yuqoriga surilyapti — oddiy scroll
        return;
      }
      s.active = true;
    }
    dy.current = delta;
    setOffset(Math.max(0, delta), false);
  }

  function onTouchEnd() {
    const s = start.current;
    start.current = null;
    if (!s || !s.active) return;
    const velocity = dy.current / Math.max(1, Date.now() - s.t); // px/ms
    if (dy.current > 120 || velocity > 0.6) {
      const h = panelRef.current?.offsetHeight ?? 600;
      setOffset(h, true);
      window.setTimeout(onClose, 200);
    } else {
      setOffset(0, true);
    }
  }

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd };
}
