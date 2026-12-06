'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useRef, useEffect } from 'react';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { useSwipeToClose } from '@/lib/hooks/use-swipe-to-close';
import { useVisualViewport } from '@/lib/hooks/use-visual-viewport';
import { cn } from '@/lib/utils';

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
}: {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  const { t } = useTranslation();
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useFocusTrap(panelRef, isOpen, onClose);
  const swipe = useSwipeToClose(panelRef, onClose, panelRef);
  const vv = useVisualViewport(isOpen);

  useEffect(() => {
    if (isOpen) {
      previouslyFocused.current = document.activeElement as HTMLElement;
      panelRef.current?.focus();
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      previouslyFocused.current?.focus();
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sizeClass = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }[size];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      // Klaviatura ochiq bo'lsa — varaq klaviatura ustida turadi
      style={vv ? { top: vv.top, height: vv.height, bottom: 'auto' } : undefined}
    >
      <div
        className="absolute inset-0 bg-black/40 animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        {...swipe}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          // iOS: telefonda pastdan chiqadigan varaq (sheet), kompyuterda markazda.
          'relative max-h-[92vh] w-full overflow-y-auto rounded-t-[22px] bg-surface px-5 pb-6 pt-2 shadow-xl animate-slide-up sm:rounded-[22px] sm:p-6 sm:animate-scale-in',
          sizeClass
        )}
        style={{ paddingBottom: vv ? '1rem' : 'max(1.5rem, env(safe-area-inset-bottom))', maxHeight: vv ? vv.height - 8 : undefined }}
      >
        <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-ink/20 sm:hidden" aria-hidden="true" />
        {title && (
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[19px] font-semibold text-ink">{title}</h2>
            <button
              onClick={onClose}
              aria-label={t('close')}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-ink/[0.08] text-ink/60 hover:bg-ink/[0.12]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
