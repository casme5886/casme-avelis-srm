import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { MerkoLogo } from '@/components/brand/merko-logo';
import { ToastProvider } from '@/lib/hooks/use-toast';
import { Toaster } from '@/components/ui/toaster';
import { SuperNav } from '@/components/superadmin/super-nav';

export const metadata = { title: 'Merko · Admin panel' };

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  // Kirmagan bo'lsa — kirish sahifasiga (admin.merko.uz ochilganda 404 emas).
  if (!user) redirect('/login');
  if (!user.isSuperadmin) notFound();

  return (
    <ToastProvider>
      <div className="min-h-screen bg-porcelain">
        <header className="sticky top-0 z-40 border-b border-ink/[0.06] bg-surface/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
            <Link href="/superadmin" className="flex items-center gap-2.5">
              <MerkoLogo height={30} />
              <span className="rounded-full bg-rose/[0.12] px-2.5 py-1 text-[12px] font-semibold text-rose">Admin</span>
            </Link>
            <SuperNav />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-5">{children}</main>
      </div>
      <Toaster />
    </ToastProvider>
  );
}
