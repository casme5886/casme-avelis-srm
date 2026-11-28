import { getCurrentUser } from '@/lib/auth/get-current-user';
import { SidebarShell } from './sidebar-shell';
import { getNavModules } from '@/lib/auth/get-nav-modules';
import { getAccountSummaryAction } from '@/lib/actions/account';

/**
 * Sidebar — Server Component (foydalanuvchini oladi), asosiy vizual
 * mantiq va collapse-holati `SidebarShell` (client) ichida — chunki
 * u `useState`/`localStorage` talab qiladi.
 *
 * Mobil navigatsiya uchun `MobileNavDrawer` ishlatiladi (bir xil
 * `NavList`ni qayta ishlatadi — DRY).
 */
export async function Sidebar() {
  const user = await getCurrentUser();
  if (!user) return null;

  const [modules, account] = await Promise.all([getNavModules(), getAccountSummaryAction().catch(() => null)]);
  return <SidebarShell role={user.role} fullName={user.fullName} modules={modules} companyName={account?.companyName ?? null} />;
}
