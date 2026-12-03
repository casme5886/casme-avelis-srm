'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, PlayCircle, Inbox, Wallet, Activity, Megaphone, LogOut, CreditCard, LifeBuoy, Users, TrendingUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const LINKS = [
  { href: '/superadmin', label: 'Mijozlar', icon: Building2, exact: true },
  { href: '/superadmin/billing', label: 'Obuna', icon: CreditCard },
  { href: '/superadmin/revenue', label: 'Daromad', icon: Wallet },
  { href: '/superadmin/activity', label: 'Faollik', icon: Activity },
  { href: '/superadmin/customers', label: 'Bot mijozlari', icon: Users },
  { href: '/superadmin/leads', label: 'Arizalar', icon: Inbox },
  { href: '/superadmin/marketing', label: 'Marketing', icon: TrendingUp },
  { href: '/superadmin/support', label: 'Yordam', icon: LifeBuoy },
  { href: '/superadmin/announcements', label: "E'lonlar", icon: Megaphone },
  { href: '/superadmin/videos', label: 'Videolar', icon: PlayCircle },
];

export function SuperNav() {
  const path = usePathname();
  const router = useRouter();
  async function logout() {
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }
  return (
    <nav className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto">
      {LINKS.map((l) => {
        const active = l.exact ? path === l.href || /^\/superadmin\/(new|[0-9a-f-]{36})/.test(path) : path.startsWith(l.href);
        const Icon = l.icon;
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium transition ${
              active ? 'bg-rose text-white' : 'text-ink/70 hover:bg-ink/[0.05]'
            }`}
          >
            <Icon size={17} />
            <span className="hidden sm:inline">{l.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={logout}
        className="ml-1 flex h-10 items-center gap-1 rounded-full px-3 text-[14px] font-medium text-ink/60 hover:bg-ink/[0.05]"
        title="Chiqish"
      >
        <LogOut size={17} />
        <span className="hidden sm:inline">Chiqish</span>
      </button>
    </nav>
  );
}
