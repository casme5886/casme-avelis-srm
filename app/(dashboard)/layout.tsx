import { redirect } from 'next/navigation';
import { VersionWatcher } from '@/components/version-watcher';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { BottomNav } from '@/components/layout/bottom-nav';
import { getNavModules } from '@/lib/auth/get-nav-modules';
import { checkTenantGate } from '@/lib/tenant/gate';
import { SYSTEM_TENANT_SLUG } from '@/lib/tenant/server';
import { AccessBlocked } from '@/components/tenant/access-blocked';
import { PermsProvider } from '@/lib/auth/perms-context';
import { ToastProvider } from '@/lib/hooks/use-toast';
import { Toaster } from '@/components/ui/toaster';
import { NoticeBar, type Announcement } from '@/components/tenant/notice-bar';
import { createAdminClient } from '@/lib/supabase/admin';
import { SuperadminActingBar } from '@/components/superadmin/acting-bar';
import { SubscriptionNoticeProvider, PaymentReminderBanner } from '@/components/tenant/payment-reminder';
import { LimitedGuard } from '@/components/tenant/limited-guard';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login');
  }

  // Ko'p mijozli tizim: manzil va obuna tekshiruvi.
  const gate = await checkTenantGate(user);
  // Bosh admin o'z do'koniga ega emas — to'g'ridan-to'g'ri admin paneliga.
  if (user.isSuperadmin && gate.tenant?.slug === SYSTEM_TENANT_SLUG) redirect('/superadmin');
  // Bosh admin bloklangan/muddati o'tgan biznesga ham kira oladi (yordam uchun).
  if (!gate.ok && !(user.isSuperadmin && gate.tenant)) {
    return (
      <AccessBlocked
        reason={gate.reason}
        tenantName={gate.tenant?.name}
        supportPhone={process.env.SUPPORT_PHONE || '+998979494499'}
        supportTelegram={process.env.SUPPORT_TELEGRAM || ''}
      />
    );
  }

  const modules = await getNavModules();

  // Obuna ogohlantirishi (faqat adminga) va Merko e'lonlari.
  let subscription: { daysLeft: number; trial: boolean; expires: string } | null = null;
  const t = gate.tenant;
  if (t?.expires_at && user.role === 'admin') {
    const todayTk = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
    const daysLeft = Math.round((Date.parse(t.expires_at) - Date.parse(todayTk)) / 86400000);
    if (daysLeft <= 10) subscription = { daysLeft: Math.max(daysLeft, 0), trial: !!t.is_trial, expires: t.expires_at };
  }
  let limitedUntil: string | null = null;
  if (gate.ok && gate.limited && t?.expires_at) {
    const d = new Date(t.expires_at + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + Math.max(0, Number(t.grace_days ?? 7)));
    limitedUntil = d.toISOString().slice(0, 10).split('-').reverse().join('.');
  }
  let announcements: Announcement[] = [];
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await createAdminClient()
      .from('announcements')
      .select('id, title, body, level, link_url, link_text, ends_at, kind, starts_at, until_at')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(5);
    announcements = ((data ?? []) as any[]).filter((a) =>
      a.kind === 'maintenance' ? !!a.until_at && new Date(a.until_at).getTime() > Date.now() : !a.ends_at || a.ends_at >= today
    );
  } catch {
    /* e'lonlar ixtiyoriy */
  }

  return (
    <PermsProvider
      value={{ role: user.role, canSeeCost: user.canSeeCost, canWholesale: user.canWholesale, isAdmin: user.role === 'admin' }}
    >
    <ToastProvider>
    <SubscriptionNoticeProvider value={subscription}>
      {user.isSuperadmin && gate.tenant && <SuperadminActingBar tenantName={gate.tenant.name} />}
      <div className="flex min-h-screen">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main className="min-w-0 flex-1 overflow-x-clip p-4 pb-36 sm:p-6 md:pb-6">
            <VersionWatcher />
            <NoticeBar subscription={null} announcements={announcements} supportPhone={process.env.SUPPORT_PHONE || '+998979494499'} />
            <LimitedGuard limited={gate.ok && !!gate.limited} blockDate={limitedUntil}>
              {children}
            </LimitedGuard>
          </main>
        </div>
      </div>
      <PaymentReminderBanner />
      <BottomNav role={user.role} modules={modules} />
      <Toaster />
    </SubscriptionNoticeProvider>
    </ToastProvider>
    </PermsProvider>
  );
}
