import Link from 'next/link';
import { Plus, Users, AlertTriangle, Wallet, TrendingUp, Sparkles, Clock, MoonStar, Store } from 'lucide-react';
import { getSuperOverviewAction, getDemoAction } from '@/lib/actions/superadmin';
import { DemoCard } from '@/components/superadmin/demo-card';
import { TenantList, type TRow } from '@/components/superadmin/tenant-list';
import { BASE_DOMAIN, tenantAccess } from '@/lib/tenant/server';
import { formatNumber } from '@/lib/utils/format';
import { MODULES, moduleInPlan } from '@/lib/tenant/plans';

export const dynamic = 'force-dynamic';

function daysLeft(expires: string | null): number | null {
  if (!expires) return null;
  return Math.ceil((new Date(expires + 'T23:59:59+05:00').getTime() - Date.now()) / 86400000);
}
const short = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.0', '')} mlrd` : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')} mln` : formatNumber(n));

function Stat({ icon, label, value, hint, tone = 'rose' }: { icon: React.ReactNode; label: string; value: string; hint?: string; tone?: 'rose' | 'amber' | 'sage' | 'danger' }) {
  const toneCls = { amber: 'bg-amber/[0.12] text-amber', sage: 'bg-sage/[0.12] text-sage', danger: 'bg-danger/[0.1] text-danger', rose: 'bg-rose/[0.12] text-rose' }[tone];
  return (
    <div className="rounded-[22px] bg-surface p-4">
      <span className={`flex h-10 w-10 items-center justify-center rounded-full ${toneCls}`}>{icon}</span>
      <p className="mt-3 text-[13px] text-warm-gray">{label}</p>
      <p className="text-[24px] font-bold tracking-tight text-ink">{value}</p>
      {hint ? <p className="text-[12px] text-warm-gray">{hint}</p> : null}
    </div>
  );
}

export default async function SuperadminHome() {
  const [{ tenants, paidThisMonth }, demo] = await Promise.all([getSuperOverviewAction(), getDemoAction()]);
  const now = Date.now();
  const rows: TRow[] = tenants.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    host: `${t.slug}.${BASE_DOMAIN}`,
    plan: t.plan_name,
    yearly: (t as any).billing_period === 'yearly',
    extras: MODULES.filter((m) => t.modules?.[m.key] === true && !moduleInPlan(m.key, t.plan_name)).length,
    priority: t.modules?.priority_support === true,
    stores: t.stores,
    maxStores: t.max_stores,
    users: t.users,
    orders30: t.orders30,
    revenue30: t.revenue30,
    lastOrderAt: t.lastOrderAt,
    createdAt: t.created_at,
    expiresAt: t.expires_at,
    daysLeft: daysLeft(t.expires_at),
    access: tenantAccess(t),
    trial: !!t.is_trial,
    price: Number(t.monthly_price || 0),
  }));

  const active = rows.filter((t) => t.access === 'ok');
  const paying = active.filter((t) => !t.trial);
  const trials = active.filter((t) => t.trial);
  const mrr = paying.reduce((s, t) => s + (t.yearly ? t.price / 12 : t.price), 0);
  const newMonth = rows.filter((t) => now - new Date(t.createdAt).getTime() < 30 * 86400000).length;
  const everTrialPaid = rows.filter((t) => !t.trial).length;
  const conv = rows.length ? Math.round((everTrialPaid / rows.length) * 100) : 0;
  const gmv = rows.reduce((s, t) => s + t.revenue30, 0);

  const soon = rows.filter((t) => t.daysLeft !== null && t.daysLeft >= 0 && t.daysLeft <= 7).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  const overdue = rows.filter((t) => t.access === 'limited' || t.access === 'expired');
  const idle = active.filter((t) => !t.lastOrderAt || now - new Date(t.lastOrderAt).getTime() > 7 * 86400000);
  const attention = [
    ...overdue.map((t) => ({ t, why: "To'lov muddati o'tgan", tone: 'danger' as const })),
    ...soon.map((t) => ({ t, why: t.daysLeft === 0 ? 'Bugun tugaydi' : `${t.daysLeft} kunda tugaydi${t.trial ? ' (sinov)' : ''}`, tone: 'amber' as const })),
    ...idle.filter((t) => !soon.includes(t)).map((t) => ({ t, why: t.lastOrderAt ? '7 kundan beri savdo yo‘q' : 'Hali savdo qilmagan', tone: 'mute' as const })),
  ].slice(0, 8);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-ink">Mijozlar</h1>
          <p className="text-[15px] text-warm-gray">Merko'dan foydalanayotgan bizneslar</p>
        </div>
        <Link href="/superadmin/new" className="flex h-12 items-center gap-2 rounded-full bg-rose px-5 text-[16px] font-semibold text-white active:scale-[0.98]">
          <Plus size={20} />
          <span className="hidden sm:inline">Yangi mijoz</span>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users size={20} />} label="Faol mijozlar" value={`${active.length} / ${rows.length}`} hint={`${paying.length} pullik · ${trials.length} sinovda`} />
        <Stat icon={<Wallet size={20} />} label="Oylik daromad (MRR)" value={short(Math.round(mrr))} hint={`Yillik: ${short(Math.round(mrr * 12))} · shu oy tushdi ${short(paidThisMonth)}`} tone="sage" />
        <Stat icon={<Sparkles size={20} />} label="Yangi (30 kun)" value={String(newMonth)} hint={`Pullikka o'tgan: ${conv}%`} />
        <Stat icon={<Store size={20} />} label="Mijozlar savdosi (30 kun)" value={short(gmv)} hint={`${rows.reduce((s, t) => s + t.orders30, 0)} ta chek · ${rows.reduce((s, t) => s + t.stores, 0)} do'kon`} tone="sage" />
      </div>

      {attention.length > 0 && (
        <section className="rounded-[24px] bg-surface p-4 sm:p-5">
          <div className="mb-2 flex items-center gap-2">
            <AlertTriangle size={18} className="text-amber" />
            <h2 className="text-[17px] font-semibold text-ink">Diqqat talab qiladi</h2>
            <span className="rounded-full bg-amber/[0.15] px-2 text-[12px] font-bold text-amber">{overdue.length + soon.length + idle.length}</span>
          </div>
          <div className="divide-y divide-ink/[0.06]">
            {attention.map(({ t, why, tone }) => (
              <Link key={t.id + why} href={`/superadmin/${t.id}`} className="flex items-center gap-3 py-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone === 'danger' ? 'bg-danger/[0.1] text-danger' : tone === 'amber' ? 'bg-amber/[0.14] text-amber' : 'bg-ink/[0.05] text-warm-gray'}`}>
                  {tone === 'mute' ? <MoonStar size={15} /> : <Clock size={15} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-medium text-ink">{t.name}</span>
                  <span className="block text-[12.5px] text-warm-gray">{why}</span>
                </span>
                <span className="shrink-0 text-[13px] font-semibold text-rose">{tone === 'mute' ? "Bog'lanish" : 'Uzaytirish'} ›</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <DemoCard demo={demo} />

      <TenantList rows={rows} />
      <p className="px-1 text-center text-[12px] text-warm-gray">
        <TrendingUp size={12} className="mr-1 inline" />
        MRR — pullik faol mijozlarning oylik to'lovi (yillik to'lov 12 ga bo'lingan).
      </p>
    </div>
  );
}
