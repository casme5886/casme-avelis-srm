'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { getBottomNavItems, type NavModules } from './nav-config';
import { BottomNavGlyph } from './bottom-nav-glyphs';
import { useTranslation } from '@/lib/i18n/language-context';
import type { UserRole } from '@/lib/auth/get-current-user';
import { usePendingBotOrders } from '@/lib/hooks/use-pending-bot-orders';

/**
 * Billz uslubidagi mobil pastki tab-navigatsiya (faqat mobil, `md:hidden`).
 * 4 ta asosiy bo'lim + "Menyu" — u /menu ("Barcha modullar") sahifasini ochadi.
 */
const TAB =
  'flex min-h-[68px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 pb-2 pt-2.5 text-[12.5px] font-medium outline-none transition-colors active:scale-95';

export function BottomNav({ role, modules }: { role: UserRole; modules?: NavModules }) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const items = getBottomNavItems(role);
  const menuActive = pathname === '/menu';
  // 🔴 Botdan yangi buyurtma bor — «Sotuv» ustida qizil nuqta
  const pending = usePendingBotOrders(!!modules?.botOrders && ['admin', 'menejer', 'operator', 'kassir'].includes(role));

  return (
    <nav
      aria-label="Asosiy navigatsiya"
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-ink/5 bg-surface/95 px-1 backdrop-blur-sm shadow-[0_-4px_16px_rgba(0,0,0,0.04)] print:hidden md:hidden"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 30px)' }}
    >
      {items.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(TAB, isActive ? 'text-rose' : 'text-slate-400 dark:text-slate-500')}
            aria-current={isActive ? 'page' : undefined}
          >
            <span className="relative">
              {item.glyph ? (
                <BottomNavGlyph name={item.glyph} size={28} />
              ) : (
                <Icon size={27} strokeWidth={isActive ? 2.25 : 1.9} />
              )}
              {item.href === '/pos' && pending.count > 0 && (
                <span
                  aria-label={`${pending.count} ta yangi buyurtma`}
                  className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold leading-none text-white ring-2 ring-surface"
                >
                  {pending.count > 9 ? '9+' : pending.count}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{t(item.labelKey)}</span>
          </Link>
        );
      })}

      <Link
        href="/menu"
        className={cn(TAB, menuActive ? 'text-rose' : 'text-slate-400 dark:text-slate-500')}
        aria-current={menuActive ? 'page' : undefined}
      >
        <BottomNavGlyph name="menu" size={28} />
        <span className="max-w-full truncate">{t('nav_more')}</span>
      </Link>
    </nav>
  );
}
