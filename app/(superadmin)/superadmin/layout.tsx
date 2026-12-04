import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { MerkoLogo } from '@/components/brand/merko-logo';
import { ToastProvider } from '@/lib/hooks/use-toast';
import { Toaster } from '@/components/ui/toaster';
import { SuperNav } from '@/components/superadmin/super-nav';
import { SuperTwoFactor } from '@/components/superadmin/two-factor';
import { twoFactorState } from '@/lib/superadmin/guard';
import { LinkTelegramButton } from '@/components/superadmin/link-telegram-button';
import { getSuperBadgesAction } from '@/lib/actions/superadmin';

export const metadata = { title: 'Merko · Admin panel' };

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  // Begona odamga admin panel borligini ham bildirmaymiz — oddiy 404.
  if (!user?.isSuperadmin) notFound();
  const tfa = await twoFactorState(user);
  const badges = tfa === 'need' ? { support: 0, leads: 0 } : await getSuperBadgesAction().catch(() => ({ support: 0, leads: 0 }));

  return (
    <ToastProvider>
      <div className="min-h-screen bg-porcelain">
        {tfa !== 'need' && <div className="hidden lg:block"><SuperNav perms={user.superPerms} badges={badges} /></div>}
        <header className="sticky top-0 z-30 border-b border-ink/[0.06] bg-surface/90 backdrop-blur print:hidden lg:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <Link href="/superadmin" className="flex items-center gap-2.5">
              <MerkoLogo height={28} />
              <span className="rounded-full bg-rose/[0.12] px-2.5 py-1 text-[12px] font-semibold text-rose">Admin</span>
            </Link>
            {tfa !== 'need' && <SuperNav perms={user.superPerms} badges={badges} />}
          </div>
        </header>
        <main className="lg:pl-[248px]"><div className="mx-auto max-w-6xl px-4 pb-16 pt-5 lg:px-8 lg:pt-7">
          {tfa === 'need' ? (
            <SuperTwoFactor />
          ) : (
            <>
              {tfa === 'no_telegram' && (
                <div className="mb-4 rounded-2xl bg-amber/[0.14] px-4 py-3 text-[14px] text-ink">
                  <b>Ikki bosqichli himoya o&apos;chiq:</b> hisobingiz Merko Telegram botiga ulanmagan. Ulang — shunda har kirishda Telegram kod so&apos;raladi.{' '}
                  <LinkTelegramButton />
                </div>
              )}
              {children}
            </>
          )}
        </div></main>
      </div>
      <Toaster />
    </ToastProvider>
  );
}
