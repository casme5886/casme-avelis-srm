'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/lib/i18n/language-context';

/**
 * Mahsulot rasmini to'liq ekranda ko'rish (Billz uslubi): tepada nom, narx,
 * SKU / shtrix-kod; o'rtada rasm (chapga-o'ngga surib almashtiriladi);
 * pastda "1 / N" va "Orqaga" tugmasi.
 */
export function ProductPhotoViewer({
  images,
  startIndex = 0,
  title,
  price,
  meta,
  onClose,
}: {
  images: string[];
  startIndex?: number;
  title: string;
  price?: string;
  meta?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [i, setI] = useState(Math.min(startIndex, Math.max(images.length - 1, 0)));
  const startX = useRef<number | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((v) => Math.min(v + 1, images.length - 1));
      if (e.key === 'ArrowLeft') setI((v) => Math.max(v - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [images.length, onClose]);

  if (!mounted || images.length === 0) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex flex-col items-center bg-black/75 px-6 text-center text-white backdrop-blur-[2px] animate-fade-in"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 2.5rem)', paddingBottom: 'max(env(safe-area-inset-bottom), 1.5rem)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div className="mt-[14vh] max-w-xs">
        <p className="line-clamp-2 text-[15px] font-semibold leading-snug">{title}</p>
        {price && <p className="mt-0.5 font-data text-[14px] font-medium">{price}</p>}
        {meta && <p className="mt-0.5 font-data text-[13px] text-white/85">{meta}</p>}
      </div>

      <div className="flex w-full items-center justify-center py-5">
        <div
          className="relative aspect-square w-[66vw] max-w-[340px] overflow-hidden rounded-[28px] bg-white/5"
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => (startX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (startX.current === null) return;
            const dx = e.changedTouches[0].clientX - startX.current;
            startX.current = null;
            if (dx < -40) setI((v) => Math.min(v + 1, images.length - 1));
            if (dx > 40) setI((v) => Math.max(v - 1, 0));
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[i]} alt={title} className="h-full w-full object-cover" draggable={false} />
        </div>
      </div>

      <p className="font-data text-[14px] font-medium">
        {i + 1} {t('of_word')} {images.length}
      </p>
      <button
        type="button"
        onClick={onClose}
        className="mt-5 h-[52px] w-[64vw] max-w-[300px] rounded-[18px] bg-white text-[16px] font-semibold text-ink/80 active:scale-[0.98]"
      >
        {t('back')}
      </button>
    </div>,
    document.body
  );
}
