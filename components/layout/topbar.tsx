import { Bell } from 'lucide-react';
import { listNotificationsAction } from '@/lib/actions/operations';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { Badge } from '@/components/ui/badge';
import { UserMenu } from '@/components/layout/user-menu';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { TopbarSearch } from '@/components/layout/topbar-search';
import { TopbarMobileMenu } from '@/components/layout/topbar-mobile-menu';

export async function Topbar() {
  const user = await getCurrentUser();

  let unreadCount = 0;
  try {
    const unread = await listNotificationsAction(true);
    unreadCount = unread.length;
  } catch {
    // Notification action requireAuth() talab qiladi — agar sessiya
    // hali tayyor bo'lmasa, jim o'tkazib yuboramiz (0 ko'rsatiladi)
  }

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-ink/10 bg-surface/80 px-4 backdrop-blur-sm print:hidden sm:px-6">
      <div className="flex flex-1 items-center gap-2">
        <TopbarSearch />
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Desktop (sm+): til, mavzu va bildirishnoma alohida tugmalar. */}
        <div className="hidden items-center gap-1.5 sm:flex sm:gap-2">
          <LanguageSwitcher />
          <ThemeToggle />

          <a
            href="/notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-warm-gray transition-colors hover:bg-ink/5 hover:text-ink"
            aria-label="Bildirishnomalar"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <Badge tone="accent" className="absolute right-0.5 top-0.5 min-w-[1.1rem] justify-center px-1">
                {unreadCount}
              </Badge>
            )}
          </a>
        </div>

        {/* ✅ YANGI: mobilda (sm dan kichik) til / mavzu / bildirishnoma
            bitta tugma ostiga yig'iladi — eksport tugmalaridagi bilan
            bir xil uslub (joy tejash uchun). */}
        <TopbarMobileMenu unreadCount={unreadCount} />

        <div className="mx-1 h-6 w-px bg-ink/10" aria-hidden="true" />

        {user && <UserMenu fullName={user.fullName} role={user.role} />}
      </div>
    </header>
  );
}
