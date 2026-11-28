'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { NavList } from './nav-list';
import { getBottomNavItems, type NavModules } from './nav-config';
import { BottomNavGlyph } from './bottom-nav-glyphs';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { useSwipeToClose } from '@/lib/hooks/use-swipe-to-close';
import { useTranslation } from '@/lib/i18n/language-context';
import type { UserRole } from '@/lib/auth/get-current-user';

/**
 * Billz uslubidagi mobil pastki tab-navigatsiya. Faqat mobil ekranlarda
 * ko'rinadi (`md:hidden`) — desktop'da doimiy Sidebar bor.
 *
 * 4 ta eng ko'p ishlatiladigan bo'lim (rolga qarab, `getBottomNavItems`)
 * + har doim mavjud "Menyu" tugmasi, u to'liq NAV ro'yxatini pastdan
 * chiqadigan varaq (bottom sheet) sifatida ochadi — `NavList`ni qayta
 * ishlatib (DRY), avvalgi hamburger-drawer o'rniga.
 */
export function BottomNav({ role, modules }: { role: UserRole; modules?: NavModules }) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const items = getBottomNavItems(role);

  function closeMenu() {
    setIsMenuOpen(false);
    menuTriggerRef.current?.focus();
  }

  useFocusTrap(panelRef, isMenuOpen, closeMenu);
  const menuScrollRef = useRef<HTMLDivElement>(null);
  const swipe = useSwipeToClose(panelRef, closeMenu, menuScrollRef);

  useEffect(() => {
    if (isMenuOpen) closeButtonRef.current?.focus();
  }, [isMenuOpen]);

  // Sahifa almashganda "Menyu" varag'ini avtomatik yopamiz.
  useEffect(() => {
    setIsMenuOpen(false);
  }, [pathname]);

  return (
    <>
      <nav
        aria-label="Asosiy navigatsiya"
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-ink/5 bg-surface/95 px-1 backdrop-blur-sm shadow-[0_-4px_16px_rgba(0,0,0,0.04)] print:hidden md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {items.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex min-h-[68px] min-w-0 flex-1 outline-none flex-col items-center justify-center gap-1 px-0.5 pb-2 pt-2.5 text-[12.5px] font-medium transition-colors active:scale-95',
                isActive ? 'text-rose' : 'text-slate-400 dark:text-slate-500'
              )}
              aria-current={isActive ? 'page' : undefined}
            >
              {item.glyph ? (
                <BottomNavGlyph name={item.glyph} size={28} />
              ) : (
                <Icon size={27} strokeWidth={isActive ? 2.25 : 1.9} />
              )}
              <span className="max-w-full truncate">{t(item.labelKey)}</span>
            </Link>
          );
        })}

        <button
          ref={menuTriggerRef}
          onClick={() => setIsMenuOpen(true)}
          aria-label={t('nav_more')}
          aria-expanded={isMenuOpen}
          className={cn(
            'flex min-h-[68px] min-w-0 flex-1 outline-none flex-col items-center justify-center gap-1 px-0.5 pb-2 pt-2.5 text-[12.5px] font-medium transition-colors active:scale-95',
            isMenuOpen ? 'text-rose' : 'text-slate-400 dark:text-slate-500'
          )}
        >
          <BottomNavGlyph name="menu" size={28} />
          <span className="max-w-full truncate">{t('nav_more')}</span>
        </button>
      </nav>

      {isMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('nav_more')}
        >
          <div className="absolute inset-0 bg-black/40" onClick={closeMenu} aria-hidden="true" />

          <div
            ref={panelRef}
            {...swipe}
            className="relative flex max-h-[85vh] flex-col rounded-t-2xl bg-porcelain px-4 pb-4 pt-3 shadow-xl animate-slide-up"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 shrink-0 rounded-full bg-ink/15" aria-hidden="true" />

            <div className="mb-3 flex shrink-0 items-center justify-between px-1">
              <span className="font-display text-lg font-medium text-ink">{t('nav_more')}</span>
              <button
                ref={closeButtonRef}
                onClick={closeMenu}
                aria-label="Yopish"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.06] text-ink/70 outline-none focus-visible:ring-2 focus-visible:ring-rose/40"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div ref={menuScrollRef} className="overflow-y-auto overscroll-contain">
              <NavList
                role={role}
                onNavigate={closeMenu}
                modules={modules}
                hideHrefs={[...items.map((i) => i.href), '/settings']}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
