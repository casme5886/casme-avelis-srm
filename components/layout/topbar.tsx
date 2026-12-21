import { MobileTopbarStart } from '@/components/layout/mobile-topbar-start';
import { Bell } from 'lucide-react';
import { TopbarSettingsLink } from '@/components/layout/topbar-settings-link';
import { TopbarHelpButton } from '@/components/layout/topbar-help-button';
import { listNotificationsAction } from '@/lib/actions/operations';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { Badge } from '@/components/ui/badge';
import { UserMenu } from '@/components/layout/user-menu';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { TopbarSearch } from '@/components/layout/topbar-search';
import { AccountSheet } from '@/components/account/account-sheet';
import { TopbarAccountOrSave } from '@/components/layout/topbar-account-or-save';
import { getAccountSummaryAction } from '@/lib/actions/account';
import { CatalogStatsButton, CatalogMoreButton } from '@/components/products/catalog-stats';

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
    <header data-topbar className="sticky top-0 z-40 flex h-[72px] items-center justify-between gap-3 sm:h-16 border-b border-ink/[0.07] bg-surface/90 px-4 backdrop-blur-sm print:hidden sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {/* Telefonda: bosh sahifada logo, qolgan sahifalarda ‹ orqaga + sahifa nomi (Billz'dagi kabi) */}
        <MobileTopbarStart />
        <TopbarSearch />
      </div>

      <div className="flex items-center gap-2.5 sm:gap-2">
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


        {user && <TopbarHelpButton />}
        {user && <TopbarSettingsLink />}
        {user && <CatalogMoreButton />}
        {user && <CatalogStatsButton />}

        <div className="mx-1 hidden h-6 w-px bg-ink/10 sm:block" aria-hidden="true" />

        {user && (
          <>
            <div className="hidden sm:block">
              <UserMenu fullName={user.fullName} role={user.role} />
            </div>
            <div className="sm:hidden">
              <TopbarAccountOrSave>
                <AccountSheet
                  fullName={user.fullName}
                  storeName={account?.branchName ?? account?.companyName ?? null}
                />
              </TopbarAccountOrSave>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
