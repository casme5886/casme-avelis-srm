'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { MerkoLogo } from '@/components/brand/merko-logo';
import { useTranslation } from '@/lib/i18n/language-context';

const HOME = ['/', '/dashboard'];
// Pastki menyudagi asosiy bo'limlar — ularda "orqaga" tugmasi kerak emas.
const ROOT_TABS = ['/products', '/pos', '/transactions', '/menu'];

/**
 * Telefonda topbar'ning chap qismi (Billz uslubi):
 *  - bosh sahifada — Merko logosi;
 *  - boshqa barcha sahifalarda — ‹ orqaga tugmasi va sahifa nomi.
 * Sahifa nomi sahifadagi birinchi <h1> dan olinadi, o'sha h1 esa telefonda
 * yashiriladi (globals.css: h1[data-lifted]) — nom ikki marta chiqmasin.
 */
export function MobileTopbarStart() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const isHome = HOME.includes(pathname);
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (isHome) {
      setTitle('');
      return;
    }
    const main = document.querySelector('main');
    if (!main) return;
    let current: HTMLElement | null = null;
    const bar = document.querySelector('[data-topbar]') as HTMLElement | null;
    const sync = () => {
      // Topbar yashirilgan sahifalarda (Menyu, Kassa, o'z sarlavhasi borlar) h1 joyida qoladi.
      const barHidden = !bar || getComputedStyle(bar).display === 'none';
      const h = barHidden ? null : (main.querySelector('h1') as HTMLElement | null);
      if (current && current !== h) current.removeAttribute('data-lifted');
      current = h;
      if (h) {
        if (!h.hasAttribute('data-lifted')) h.setAttribute('data-lifted', '');
        setTitle(h.textContent?.trim() ?? '');
      } else {
        setTitle('');
      }
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(main, { childList: true, subtree: true, characterData: true });
    return () => {
      mo.disconnect();
      current?.removeAttribute('data-lifted');
    };
  }, [pathname, isHome]);

  if (isHome) {
    return (
      <Link href="/dashboard" className="flex items-center gap-2.5 sm:hidden" aria-label="Bosh sahifa">
        <MerkoLogo height={38} />
      </Link>
    );
  }

  const goBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      const parent = pathname.split('/').slice(0, -1).join('/');
      router.push(parent || '/dashboard');
    }
  };

  return (
    <div className="flex min-w-0 items-center sm:hidden">
      {!ROOT_TABS.includes(pathname) && (
      <button
        type="button"
        onClick={goBack}
        aria-label={t('back')}
        className="-ml-2 flex h-12 w-10 shrink-0 items-center justify-center text-rose"
      >
        <ChevronLeft size={34} strokeWidth={2.4} />
      </button>
      )}
      {title && (
        <span
          className={`truncate font-bold leading-tight tracking-tight text-ink ${
            title.length > 20 ? 'text-[19px]' : title.length > 13 ? 'text-[22px]' : 'text-[26px]'
          }`}
        >
          {title}
        </span>
      )}
    </div>
  );
}
