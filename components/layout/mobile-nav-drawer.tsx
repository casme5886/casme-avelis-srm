'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useState, useRef, useEffect } from 'react';
import { NavList } from './nav-list';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import type { UserRole } from '@/lib/auth/get-current-user';

/**
 * Mobil ekranlarda (< md) ko'rinadigan hamburger tugma + slide-over
 * drawer. Desktop'da butunlay yashirin (`md:hidden`), chunki u yerda
 * doimiy Sidebar bor.
 *
 * a11y (Escape + focus trap) — `useFocusTrap()` umumiy hook orqali
 * (`Modal`/`Dropdown` bilan bir xil, DRY).
 */
export function MobileNavDrawer({ role }: { role: UserRole }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  function close() {
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  useFocusTrap(panelRef, isOpen, close);

  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [isOpen]);

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        onClick={() => setIsOpen(true)}
        aria-label={t('open_menu')}
        aria-expanded={isOpen}
        className="flex h-11 w-11 items-center justify-center rounded hover:bg-ink/5"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
        </svg>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label={t('nav_menu')}>
          {/* Orqa fon — bosilganda yopiladi */}
          <div className="absolute inset-0 bg-black/40" onClick={close} aria-hidden="true" />

          {/* Slide-over panel */}
          <div
            ref={panelRef}
            className="relative flex h-full w-72 flex-col bg-porcelain px-4 py-6 shadow-xl animate-slide-up"
          >
            <div className="mb-6 flex items-center justify-between px-2">
              <span className="font-display text-[18px] font-bold text-ink">Merko</span>
              <button
                ref={closeButtonRef}
                onClick={close}
                aria-label={t('close')}
                className="flex h-9 w-9 items-center justify-center rounded hover:bg-ink/5"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <NavList role={role} onNavigate={close} />
          </div>
        </div>
      )}
    </div>
  );
}
