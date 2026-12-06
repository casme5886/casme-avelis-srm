'use client';

import { useEffect, useState } from 'react';

/**
 * Telefonda klaviatura ochilganda ko'rinadigan maydon (visualViewport).
 * iOS'da `position:fixed; bottom:0` varaq klaviatura ostida qolib, pastga tushib ketadi —
 * varaqni shu maydonga joylashtirsak, Billz'dagidek klaviatura ustiga ko'tariladi.
 * Qaytaradi: { top, height } (px) yoki null (kompyuter / qo'llanmasa).
 */
export function useVisualViewport(active = true): { top: number; height: number } | null {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    if (!active || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      // Klaviatura yopiq bo'lsa (deyarli to'liq balandlik) — oddiy joylashuv
      const kb = window.innerHeight - vv.height - vv.offsetTop;
      setBox(kb > 60 ? { top: vv.offsetTop, height: vv.height } : null);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setBox(null);
    };
  }, [active]);
  return box;
}
