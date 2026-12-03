'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MerkoLogo, MerkoMark } from '@/components/brand/merko-logo';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { NavList } from './nav-list';
import type { NavModules } from './nav-config';
import type { UserRole } from '@/lib/auth/get-current-user';

const STORAGE_KEY = 'sidebar-collapsed';

export function SidebarShell({
  role,
  modules,
  fullName,
  companyName,
}: {
  role: UserRole;
  modules?: NavModules;
  fullName: string;
  companyName?: string | null;
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setCollapsed(localStorage.getItem(STORAGE_KEY) === '1');
  }, []);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
  }

  // Hydratsiya nomuvofiqligining oldini olish uchun — birinchi renderda
  // har doim "kengaytirilgan" holatni ko'rsatamiz (server bilan bir xil),
  // haqiqiy saqlangan holat faqat mount'dan keyin qo'llaniladi.
  const isCollapsed = mounted && collapsed;

  return (
    <aside
      className={`sticky top-0 hidden h-screen shrink-0 self-start flex-col border-r border-ink/[0.07] bg-surface py-6 transition-[width] duration-200 md:flex print:hidden ${
        isCollapsed ? 'w-[76px] px-3' : 'w-64 px-4'
      }`}
    >
      <div className="mb-8 flex items-center justify-between px-1">
        <Link href="/dashboard" className={isCollapsed ? 'sr-only' : 'block'}>
          <MerkoLogo height={30} />
          {companyName && <span className="mt-2 block truncate text-xs text-warm-gray">{companyName}</span>}
        </Link>
        {isCollapsed && (
          <Link href="/dashboard" aria-label={t('home_link')} className="mx-auto">
            <MerkoMark height={26} />
          </Link>
        )}
      </div>

      <NavList role={role} collapsed={isCollapsed} modules={modules} />

      <div className="mt-4 space-y-2 border-t border-ink/10 pt-4">
        {!isCollapsed && (
          <div className="px-2">
            <p className="truncate text-sm font-medium text-ink">{fullName}</p>
            <p className="text-xs capitalize text-warm-gray">{role}</p>
          </div>
        )}

        <button
          onClick={toggle}
          aria-label={isCollapsed ? t('open_menu') : t('collapse_menu')}
          className={`flex h-9 items-center gap-2 rounded-lg text-warm-gray transition-colors hover:bg-ink/5 hover:text-ink ${
            isCollapsed ? 'w-9 justify-center' : 'w-full justify-start px-2'
          }`}
        >
          {isCollapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
          {!isCollapsed && <span className="text-xs font-medium">{t('collapse')}</span>}
        </button>
      </div>
    </aside>
  );
}
