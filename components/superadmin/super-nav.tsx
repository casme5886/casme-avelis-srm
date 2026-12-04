'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2, PlayCircle, Inbox, Wallet, Activity, Megaphone, LogOut, CreditCard, LifeBuoy, Users, UserRound, TrendingUp, ShieldCheck, Menu, X, ExternalLink,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { MerkoLogo } from '@/components/brand/merko-logo';

type L = { href: string; label: string; icon: typeof Building2; exact?: boolean; perm?: string; owner?: boolean; badge?: 'support' | 'leads' };
const GROUPS: { title: string; links: L[] }[] = [
  { title: 'Asosiy', links: [{ href: '/superadmin', label: 'Mijozlar', icon: Building2, exact: true }] },
  {
    title: 'Moliya',
    links: [
      { href: '/superadmin/billing', label: 'Obuna', icon: CreditCard, perm: 'billing' },
      { href: '/superadmin/revenue', label: 'Daromad', icon: Wallet, perm: 'billing' },
    ],
  },
  {
    title: 'Mijozlar bilan ishlash',
    links: [
      { href: '/superadmin/support', label: 'Yordam', icon: LifeBuoy, perm: 'support', badge: 'support' },
      { href: '/superadmin/leads', label: 'Arizalar', icon: Inbox, perm: 'marketing', badge: 'leads' },
      { href: '/superadmin/shoppers', label: 'Xaridorlar', icon: UserRound, perm: 'customers' },
      { href: '/superadmin/customers', label: 'Bot va katalog', icon: Users, perm: 'customers' },
      { href: '/superadmin/activity', label: 'Faollik', icon: Activity, perm: 'tenants' },
    ],
  },
  {
    title: 'Marketing',
    links: [
      { href: '/superadmin/marketing', label: 'Marketing', icon: TrendingUp, perm: 'marketing' },
      { href: '/superadmin/announcements', label: "E'lonlar", icon: Megaphone, perm: 'marketing' },
      { href: '/superadmin/videos', label: 'Videolar', icon: PlayCircle, perm: 'marketing' },
    ],
  },
  { title: 'Tizim', links: [{ href: '/superadmin/team', label: 'Jamoa', icon: ShieldCheck, owner: true }] },
];

function useNav(perms: string[] | null) {
  const path = usePathname();
  const allowed = (l: L) => (l.owner ? perms == null : !l.perm || perms == null || perms.includes(l.perm));
  const isActive = (l: L) => (l.exact ? path === l.href || /^\/superadmin\/(new|[0-9a-f-]{36})/.test(path) : path.startsWith(l.href));
  return { allowed, isActive, path };
}

function Links({ perms, badges, onNav }: { perms: string[] | null; badges: { support: number; leads: number }; onNav?: () => void }) {
  const { allowed, isActive } = useNav(perms);
  return (
    <div className="space-y-5">
      {GROUPS.map((g) => {
        const ls = g.links.filter(allowed);
        if (!ls.length) return null;
        return (
          <div key={g.title}>
            <p className="mb-1.5 px-3 text-[11.5px] font-semibold uppercase tracking-wide text-warm-gray/80">{g.title}</p>
            <div className="space-y-0.5">
              {ls.map((l) => {
                const Icon = l.icon;
                const on = isActive(l);
                const n = l.badge ? badges[l.badge] : 0;
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={onNav}
                    className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium transition ${on ? 'bg-rose text-white' : 'text-ink/75 hover:bg-ink/[0.05]'}`}
                  >
                    <Icon size={18} />
                    <span className="flex-1">{l.label}</span>
                    {n > 0 && (
                      <span className={`min-w-[22px] rounded-full px-1.5 text-center text-[12px] font-bold leading-[22px] ${on ? 'bg-white/25 text-white' : 'bg-danger text-white'}`}>{n > 99 ? '99+' : n}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Footer({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="space-y-0.5 border-t border-ink/[0.06] pt-3">
      <a href="/dashboard" className="flex h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium text-ink/75 hover:bg-ink/[0.05]">
        <ExternalLink size={18} /> Merko SRM'ga o'tish
      </a>
      <button type="button" onClick={onLogout} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium text-ink/60 hover:bg-ink/[0.05]">
        <LogOut size={18} /> Chiqish
      </button>
    </div>
  );
}

/** Kompyuterda chap menyu, telefonda tepadagi tugma orqali ochiladigan menyu. */
export function SuperNav({ perms, badges }: { perms: string[] | null; badges: { support: number; leads: number } }) {
  const router = useRouter();
  const { path } = useNav(perms);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  async function logout() {
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }
  const total = badges.support + badges.leads;
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-ink/[0.06] bg-surface px-3 pb-4 pt-4 print:hidden lg:flex">
        <Link href="/superadmin" className="mb-5 flex items-center gap-2.5 px-3">
          <MerkoLogo height={28} />
          <span className="rounded-full bg-rose/[0.12] px-2.5 py-1 text-[12px] font-semibold text-rose">Admin</span>
        </Link>
        <nav className="no-scrollbar flex-1 overflow-y-auto">
          <Links perms={perms} badges={badges} />
        </nav>
        <Footer onLogout={logout} />
      </aside>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.06] text-ink lg:hidden"
        aria-label="Menyu"
      >
        <Menu size={22} />
        {total > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-danger px-1 text-[11px] font-bold leading-[18px] text-white">{total}</span>}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-[300px] flex-col bg-surface px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-4 shadow-xl animate-[slide-in-left_0.22s_ease-out]">
            <div className="mb-4 flex items-center justify-between px-3">
              <MerkoLogo height={26} />
              <button type="button" onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full bg-ink/[0.06]" aria-label="Yopish">
                <X size={20} />
              </button>
            </div>
            <nav className="no-scrollbar flex-1 overflow-y-auto">
              <Links perms={perms} badges={badges} onNav={() => setOpen(false)} />
            </nav>
            <Footer onLogout={logout} />
          </div>
        </div>
      )}
    </>
  );
}
