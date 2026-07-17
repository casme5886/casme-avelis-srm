'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { NAV } from './nav-config';
import { useTranslation } from '@/lib/i18n/language-context';
import type { UserRole } from '@/lib/auth/get-current-user';

export function NavList({
  role,
  collapsed = false,
  onNavigate,
}: {
  role: UserRole;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { t } = useTranslation();

  return (
    <nav className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden">
      {NAV.map((group) => {
        const visibleItems = group.items.filter((item) => item.roles.includes(role));
        if (visibleItems.length === 0) return null;

        return (
          <div key={group.labelKey ?? 'root'}>
            {group.labelKey && !collapsed && (
              <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-warm-gray/70">
                {t(group.labelKey)}
              </p>
            )}
            <ul className="space-y-0.5">
              {visibleItems.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                const label = t(item.labelKey);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? label : undefined}
                      className={cn(
                        // min-h-11 — touch-friendly (≥44px) maqsad hajmi
                        'group relative flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150',
                        collapsed && 'justify-center px-0',
                        isActive
                          ? 'bg-rose text-white shadow-sm'
                          : 'text-ink/70 hover:bg-ink/5 hover:text-ink'
                      )}
                    >
                      {isActive && !collapsed && (
                        <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-white/80" aria-hidden="true" />
                      )}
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
