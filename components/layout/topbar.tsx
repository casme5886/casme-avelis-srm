import Link from 'next/link';
import { Bell, Settings } from 'lucide-react';
import { listNotificationsAction } from '@/lib/actions/operations';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { Badge } from '@/components/ui/badge';
import { UserMenu } from '@/components/layout/user-menu';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { TopbarSearch } from '@/components/layout/topbar-search';
import { TopbarMobileMenu } from '@/components/layout/topbar-mobile-menu';
import { AccountSheet } from '@/components/account/account-sheet';
import { getAccountSummaryAction } from '@/lib/actions/account';

export async function Topbar() {
  const user = await getCurrentUser();
  const account = user ? await getAccountSummaryAction().catch(() => null) : null;

  let unreadCount = 0;
  try {
    const unread = await listNotificationsAction(true);
    unreadCount = unread.length;
  } catch {
    // Notification action requireAuth() talab qiladi — agar sessiya
    // hali tayyor bo'lmasa, jim o'tkazib yuboramiz (0 ko'rsatiladi)
  }

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-ink/[0.07] bg-surface/90 px-4 backdrop-blur-sm print:hidden sm:px-6">
      <div className="flex flex-1 items-center gap-2">
        {/* Telefonda: chapda tizim belgisi (Billz'dagi kabi) */}
        <Link href="/dashboard" className="flex items-center gap-2.5 sm:hidden" aria-label="Bosh sahifa">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose text-[17px] font-bold text-white">
            S
          </span>
          <span className="text-[19px] font-bold tracking-[0.18em] text-ink">SRM</span>
        </Link>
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

        {user && (
          <Link
            href="/settings"
            aria-label="Sozlamalar"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-ink/[0.06] text-rose sm:hidden"
          >
            <Settings size={20} />
          </Link>
        )}

        <div className="mx-1 hidden h-6 w-px bg-ink/10 sm:block" aria-hidden="true" />

        {user && (
          <>
            <div className="hidden sm:block">
              <UserMenu fullName={user.fullName} role={user.role} />
            </div>
            <div className="sm:hidden">
              <AccountSheet
                fullName={user.fullName}
                storeName={account?.branchName ?? account?.companyName ?? null}
              />
            </div>
          </>
        )}
      </div>
    </header>
  );
}
