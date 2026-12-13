'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Butun ilovada (Merko, bot mini-ilovasi, do'kon sahifalari) qidiruv maydoniga yozilganda
 * oxirida «×» chiqadi — bosilsa qidiruv tozalanadi. Har bir sahifani alohida o'zgartirmaslik uchun
 * qidiruv maydonlari avtomatik topiladi. O'z «×» tugmasi bor maydonlar va [data-no-clear] — tegilmaydi.
 */
// Faqat qidiruv maydonlari (Artikul, Shtrix-kod kabi oddiy forma maydonlari emas)
const HINT = /qidir|izla|search|поиск|найти|искать|搜索/i;

function isSearchInput(el: Element | null): el is HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) return false;
  if (el.disabled || el.readOnly || el.closest('[data-no-clear]')) return false;
  const type = (el.getAttribute('type') || 'text').toLowerCase();
  if (type === 'search') return true;
  if (type !== 'text') return false;
  return HINT.test(el.placeholder || '') || HINT.test(el.getAttribute('aria-label') || '');
}

/** Maydon yonida allaqachon o'zining tozalash tugmasi bormi */
function hasOwnClear(el: HTMLInputElement): boolean {
  const box = el.parentElement;
  if (!box) return false;
  return Array.from(box.querySelectorAll('button')).some((b) => {
    const label = (b.getAttribute('aria-label') || '').toLowerCase();
    return /tozala|clear|очист|сброс/.test(label) || !!b.querySelector('svg.lucide-x');
  });
}

function clearInput(el: HTMLInputElement) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(el, '');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

type Spot = { el: HTMLInputElement; top: number; left: number; size: number };

export function SearchClear() {
  const [spots, setSpots] = useState<Spot[]>([]);

  useEffect(() => {
    let raf = 0;
    let scrolling = false;
    let scrollTimer = 0;
    const padded = new WeakSet<HTMLInputElement>();

    const measure = () => {
      raf = 0;
      const out: Spot[] = [];
      document.querySelectorAll('input').forEach((node) => {
        if (!isSearchInput(node) || !node.value || hasOwnClear(node)) return;
        const r = node.getBoundingClientRect();
        if (r.width < 80 || r.height < 20 || r.bottom < 0 || r.top > window.innerHeight) return;
        // Ustida boshqa oyna (varaq, modal) bo'lsa — ko'rsatilmaydi
        const top = document.elementFromPoint(r.left + Math.min(20, r.width / 2), r.top + r.height / 2);
        if (top && top !== node && !node.contains(top) && !(top instanceof HTMLElement && top.contains(node)) && !(top as HTMLElement).closest?.('[data-search-clear]')) return;
        const size = Math.max(28, Math.min(36, r.height - 8));
        // «×» joyida boshqa tugma (masalan filtr) tursa — ustiga chiqmaymiz
        const atX = document.elementFromPoint(r.right - size / 2 - 4, r.top + r.height / 2);
        if (atX && atX !== node && !node.contains(atX) && !(atX as HTMLElement).closest?.('[data-search-clear]')) return;
        if (!padded.has(node)) {
          padded.add(node);
          const pr = parseFloat(getComputedStyle(node).paddingRight) || 0;
          if (pr < size + 6) node.style.paddingRight = `${size + 8}px`;
        }
        out.push({ el: node, top: r.top + (r.height - size) / 2, left: r.right - size - 4, size });
      });
      setSpots((prev) =>
        prev.length === out.length && prev.every((p, i) => p.el === out[i].el && p.top === out[i].top && p.left === out[i].left) ? prev : out
      );
    };
    const schedule = () => {
      if (scrolling) return;
      if (!raf) raf = requestAnimationFrame(measure);
    };
    // Sahifa aylantirilayotganda «×» yashiriladi (aks holda maydondan orqada qolib «qimirlaydi»),
    // aylantirish tugagach o'z joyida qayta chiqadi.
    const onScroll = () => {
      if (!scrolling) {
        scrolling = true;
        cancelAnimationFrame(raf);
        raf = 0;
        setSpots((p) => (p.length ? [] : p));
      }
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrolling = false;
        schedule();
      }, 160);
    };

    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['value', 'style', 'class'] });
    document.addEventListener('input', schedule, true);
    document.addEventListener('change', schedule, true);
    document.addEventListener('focusin', schedule, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    const timer = window.setInterval(schedule, 700); // skaner kabi dasturiy o'zgarishlar uchun
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      document.removeEventListener('input', schedule, true);
      document.removeEventListener('change', schedule, true);
      document.removeEventListener('focusin', schedule, true);
      window.removeEventListener('scroll', onScroll, true);
      window.clearTimeout(scrollTimer);
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
      window.clearInterval(timer);
    };
  }, []);

  if (!spots.length) return null;
  return createPortal(
    <>
      {spots.map((s, i) => (
        <button
          key={i}
          type="button"
          aria-label="Qidiruvni tozalash"
          data-search-clear
          // Bosilganda maydon fokusini yo'qotmasin (klaviatura yopilib-ochilmasin)
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => clearInput(s.el)}
          style={{ position: 'fixed', top: s.top, left: s.left, width: s.size, height: s.size, zIndex: 9990 }}
          className="flex items-center justify-center rounded-full text-warm-gray active:opacity-60"
        >
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-ink/[0.18] text-white">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </span>
        </button>
      ))}
    </>,
    document.body
  );
}
