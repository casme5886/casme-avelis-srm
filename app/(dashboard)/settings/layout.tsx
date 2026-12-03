import { getCurrentUser } from '@/lib/auth/get-current-user';
import { SettingsDesktopNav } from '@/components/settings/settings-desktop-nav';

/** Kompyuterda: chapda sozlamalar menyusi, o'ngda tanlangan bo'lim. Telefonda — avvalgidek. */
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const flags = {
    isAdmin: user?.role === 'admin',
    globalAdmin: user?.role === 'admin' && !user?.branchId,
    isSuperadmin: !!user?.isSuperadmin,
  };
  return (
    <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <aside className="sticky top-4 hidden max-h-[calc(100vh-6rem)] overflow-y-auto pb-4 lg:block">
        <SettingsDesktopNav {...flags} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
