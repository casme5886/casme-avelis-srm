'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { ShoppingBag } from 'lucide-react';
import { NAV, ORDER_ROLES, BOT_ORDER_ROLES, moduleHiddenHrefs, type NavGroup, type NavModules } from './nav-config';
import { useTranslation } from '@/lib/i18n/language-context';
import type { UserRole } from '@/lib/auth/get-current-user';

export function NavList({
  role,
  collapsed = false,
  onNavigate,
  modules,
  hideHrefs = [],
}: {
  role: UserRole;
  collapsed?: boolean;
  onNavigate?: () => void;
  modules?: NavModules;
  /** Mobil menyuda: pastki panel/tepada allaqachon bor bo'limlar. */
  hideHrefs?: string[];
}) {
  const pathname = usePathname();
  const { t } = useTranslation();

  // «Buyurtmalar» — faqat onlayn buyurtma yoqilgan do'konlar bo'lsa.
  const stores = modules?.orderStores ?? [];
  const botItems = modules?.botOrders ? [{ href: '/orders/bot', labelKey: 'Telegram buyurtmalar' as never, icon: ShoppingBag, roles: BOT_ORDER_ROLES }] : [];
  const groups: NavGroup[] = stores.length || botItems.length
    ? [
        NAV[0],
        {
          labelKey: 'group_orders',
          items: [...botItems, ...stores.map((s) => ({
            href: `/orders/store/${s.id}`,
            labelKey: s.name as never,
            icon: ShoppingBag,
            roles: ORDER_ROLES,
          }))],
        },
        ...NAV.slice(1),
      ]
    : NAV;
  const dynamicHrefs = new Set([...botItems.map((b) => b.href), ...stores.map((s) => `/orders/store/${s.id}`)]);
  const moduleHidden = moduleHiddenHrefs(modules);

  return (
    <nav className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden">
      {groups.map((group) => {
        const visibleItems = group.items.filter(
          (item) =>
            item.roles.includes(role) &&
            !hideHrefs.includes(item.href) &&
            !moduleHidden.includes(item.href)
        );
        if (visibleItems.length === 0) return null;

        return (
          <div key={group.labelKey ?? 'root'}>
            {group.labelKey && !collapsed && (
              <p className="mb-1.5 px-2 text-[12px] font-semibold uppercase tracking-wide text-warm-gray">
                {t(group.labelKey)}
              </p>
            )}
            <ul className="space-y-0.5">
              {visibleItems.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                const label = dynamicHrefs.has(item.href) ? String(item.labelKey) : t(item.labelKey);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? label : undefined}
                      className={cn(
                        // min-h-11 — touch-friendly (≥44px) maqsad hajmi
                        'group relative flex min-h-[44px] items-center gap-3 rounded-[10px] px-3 py-2.5 text-[15px] font-medium transition-colors duration-150',
                        collapsed && 'justify-center px-0',
                        isActive
                          ? 'bg-rose text-white'
                          : 'text-ink/70 hover:bg-ink/5 hover:text-ink'
                      )}
                    >
                      <Icon
                        size={18}
                        strokeWidth={isActive ? 2.25 : 1.75}
                        className="shrink-0 transition-transform group-hover:scale-105"
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
