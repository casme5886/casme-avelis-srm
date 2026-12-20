'use client';

import Link from 'next/link';
import { MessageCircle, Settings, Sparkles } from 'lucide-react';
import { NAV, ORDER_ROLES, BOT_ORDER_ROLES, moduleHiddenHrefs, type NavModules } from './nav-config';
import { BottomNavGlyph, type BottomGlyph } from './bottom-nav-glyphs';
import { AccountSheet } from '@/components/account/account-sheet';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import type { UserRole } from '@/lib/auth/get-current-user';
import type { ReactNode } from 'react';

type Tile = { href: string; label: TranslationKey | string; raw?: boolean };
type Section = { key: string; title: TranslationKey; icon: ReactNode; tiles: Tile[] };

// NAV'dan rolni olish (bitta manba — ruxsatlar takrorlanmasin).
const ROLES = new Map<string, UserRole[]>(NAV.flatMap((g) => g.items.map((i) => [i.href, i.roles] as const)));

function Glyph({ name }: { name: BottomGlyph }) {
  return <BottomNavGlyph name={name} size={24} />;
}

function PersonGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <circle cx="12" cy="7.5" r="4.5" />
      <path d="M3.5 20.2c0-4 3.8-6.7 8.5-6.7s8.5 2.7 8.5 6.7c0 .7-.5 1.3-1.2 1.3H4.7c-.7 0-1.2-.6-1.2-1.3Z" />
    </svg>
  );
}

function ChartGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <rect x="3" y="12" width="4.5" height="9" rx="1.5" />
      <rect x="9.75" y="7" width="4.5" height="14" rx="1.5" />
      <rect x="16.5" y="3" width="4.5" height="18" rx="1.5" />
    </svg>
  );
}

function BagGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M7 8V7a5 5 0 0 1 10 0v1h1.6c.8 0 1.5.6 1.6 1.4l1 10.4A2 2 0 0 1 19.2 22H4.8a2 2 0 0 1-2-2.2l1-10.4C3.9 8.6 4.6 8 5.4 8H7Zm2 0h6V7a3 3 0 0 0-6 0v1Z" />
    </svg>
  );
}

function CogGlyph() {
  return <Settings size={22} strokeWidth={2.4} />;
}

export function MenuModules({
  role,
  modules,
  fullName,
  storeName,
}: {
  role: UserRole;
  modules: NavModules;
  fullName: string;
  storeName: string | null;
}) {
  const { t } = useTranslation();

  const sections: Section[] = [
    {
      key: 'products',
      title: 'menu_group_products',
      icon: <Glyph name="catalog" />,
      tiles: [
        { href: '/products', label: 'bnav_catalog' },
        { href: '/warehouse/stock', label: 'nav_warehouse_stock' },
        { href: '/warehouse/inventory', label: 'nav_inventory' },
        { href: '/warehouse/movements', label: 'nav_warehouse_movements' },
        { href: '/warehouse/receive', label: 'nav_warehouse_receive' },
        { href: '/defects', label: 'nav_defects' },
        { href: '/warehouse/list', label: 'nav_warehouse_list' },
        { href: '/suppliers', label: 'nav_suppliers' },
        { href: '/import', label: 'nav_import' },
      ],
    },
    {
      key: 'sales',
      title: 'menu_group_sales',
      icon: <Glyph name="sale" />,
      tiles: [
        { href: '/pos', label: 'menu_new_sale' },
        { href: '/transactions', label: 'nav_transactions' },
        { href: '/returns', label: 'nav_returns' },
      ],
    },
    {
      key: 'orders',
      title: 'group_orders',
      icon: <BagGlyph />,
      tiles: [
        ...(modules.botOrders ? [{ href: '/orders/bot', label: '🛒 Telegram buyurtmalar', raw: true }] : []),
        ...modules.orderStores.map((s) => ({ href: `/orders/store/${s.id}`, label: s.name, raw: true })),
      ],
    },
    {
      key: 'customers',
      title: 'menu_group_customers',
      icon: <PersonGlyph />,
      tiles: [
        { href: '/customers', label: 'menu_all_customers' },
        { href: '/promotions', label: 'nav_promotions' },
        { href: '/gift-cards', label: 'nav_gift_cards' },
      ],
    },
    {
      key: 'reports',
      title: 'group_reports',
      icon: <ChartGlyph />,
      tiles: [
        { href: '/reports', label: 'nav_reports_overview' },
        { href: '/reports/sales', label: 'nav_reports_sales' },
        { href: '/reports/profit-loss', label: 'nav_reports_profit_loss' },
        { href: '/reports/inventory', label: 'nav_reports_inventory' },
        { href: '/reports/expenses', label: 'nav_reports_expenses' },
        { href: '/reports/customer-debt', label: 'nav_reports_customer_debt' },
        { href: '/reports/employee-performance', label: 'nav_reports_employee_performance' },
        { href: '/reports/cashier', label: 'nav_reports_cashier' },
        { href: '/reports/warehouse', label: 'nav_reports_warehouse' },
      ],
    },
    {
      key: 'management',
      title: 'group_management',
      icon: <CogGlyph />,
      tiles: [
        { href: '/employees', label: 'nav_employees' },
        { href: '/accounting', label: 'nav_accounting' },
        { href: '/settings', label: 'nav_settings' },
      ],
    },
  ];

  const hidden = moduleHiddenHrefs(modules);
  const allowed = (tile: Tile) => {
    if (hidden.includes(tile.href)) return false;
    const roles = tile.href === '/orders/bot' ? BOT_ORDER_ROLES : tile.raw ? ORDER_ROLES : ROLES.get(tile.href);
    return !roles || roles.includes(role);
  };

  return (
    <div className="-mx-4 -mt-4 space-y-3 sm:mx-0 sm:mt-0">
      {/* Billz uslubi: telefonda umumiy tepa panel o'rniga sahifa sarlavhasi */}
      <style>{'@media (max-width: 639px) { [data-topbar] { display: none; } }'}</style>

      <header
        className="flex items-center justify-between gap-3 rounded-b-[24px] bg-surface px-5 pb-4 shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:rounded-[24px] sm:pt-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}
      >
        <h1 className="truncate whitespace-nowrap text-[27px] font-bold leading-tight tracking-tight text-ink">{t('menu_title')}</h1>
        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/settings"
            aria-label={t('nav_settings')}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.06] text-rose"
          >
            <Settings size={24} />
          </Link>
          <AccountSheet fullName={fullName} storeName={storeName} />
        </div>
      </header>

      <div className="space-y-3 px-3 sm:px-0">
        {/* Birinchi qator: Merko bilan chat va AI yordamchi */}
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            href="/help/support"
            className="flex min-h-[64px] items-center gap-3 rounded-[22px] bg-rose px-4 py-3 text-white shadow-[0_6px_18px_rgba(0,0,0,0.12)] transition active:scale-[0.97]"
          >
            <MessageCircle size={24} className="shrink-0" />
            <span className="text-[15px] font-semibold leading-snug">{t('help_chat_merko')}</span>
          </Link>
          <Link
            href="/help/ai"
            className="flex min-h-[64px] items-center gap-3 rounded-[22px] bg-surface px-4 py-3 text-ink transition active:scale-[0.97]"
          >
            <Sparkles size={24} className="shrink-0 text-rose" />
            <span className="text-[15px] font-semibold leading-snug">{t('help_ai_assistant')}</span>
          </Link>
        </div>
        {sections.map((sec) => {
          const tiles = sec.tiles.filter(allowed);
          if (tiles.length === 0) return null;
          return (
            <section key={sec.key} className="overflow-hidden rounded-[24px] bg-surface">
              <div className="flex items-center gap-3 border-b border-ink/[0.06] px-5 py-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose/[0.12] text-rose">
                  {sec.icon}
                </span>
                <h2 className="text-[22px] font-bold tracking-tight text-ink">{t(sec.title)}</h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5 p-3.5">
                {tiles.map((tile) => (
                  <Link
                    key={tile.href}
                    href={tile.href}
                    className="flex min-h-[60px] items-center justify-center rounded-2xl bg-ink/[0.05] px-3 py-2.5 text-center text-[15px] font-semibold leading-snug text-ink/75 transition active:scale-[0.97] active:bg-ink/[0.09]"
                  >
                    {tile.raw ? tile.label : t(tile.label as TranslationKey)}
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
