import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { BottomNav } from '@/components/layout/bottom-nav';
import { ToastProvider } from '@/lib/hooks/use-toast';
import { Toaster } from '@/components/ui/toaster';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login');
  }

  return (
    <ToastProvider>
      <div className="flex min-h-screen">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main className="flex-1 overflow-y-auto p-4 pb-24 sm:p-6 md:pb-6">{children}</main>
        </div>
      </div>
      <BottomNav role={user.role} />
      <Toaster />
    </ToastProvider>
  );
}
