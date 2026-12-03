'use client';

import { useEffect, type RefObject } from 'react';

/**
 * Modal/Drawer/Dropdown kabi "overlay" komponentlar uchun umumiy a11y
 * xatti-harakati: Escape bilan yopish + Tab/Shift+Tab faqat panel
 * ICHIDA aylanishi (focus trap).
 *
 * Avval bu mantiq `MobileNavDrawer`da alohida yozilgan edi — endi
 * `Modal`/`Dropdown` bilan BIRGA shu yerdan qayta ishlatiladi (DRY).
 */
export function useFocusTrap(
  panelRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void
) {
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, panelRef, onClose]);
}
