import Link from 'next/link';
import { Plus, Store, Users, AlertTriangle, Wallet, ChevronRight } from 'lucide-react';
import { getSuperOverviewAction, getDemoAction } from '@/lib/actions/superadmin';
import { DemoCard } from '@/components/superadmin/demo-card';
import { BASE_DOMAIN, tenantAccess } from '@/lib/tenant/server';
import { formatNumber } from '@/lib/utils/format';
import { MODULES, moduleInPlan } from '@/lib/tenant/plans';

export const dynamic = 'force-dynamic';

function daysLeft(expires: string | null): number | null {
  if (!expires) return null;
  return Math.ceil((new Date(expires + 'T23:59:59+05:00').getTime() - Date.now()) / 86400000);
}

function Stat({ icon, label, value, tone = 'rose' }: { icon: React.ReactNode; label: string; value: string; tone?: 'rose' | 'amber' | 'sage' }) {
  const toneCls = tone === 'amber' ? 'bg-amber/[0.12] text-amber' : tone === 'sage' ? 'bg-sage/[0.12] text-sage' : 'bg-rose/[0.12] text-rose';
  return (
    <div className="rounded-[22px] bg-surface p-4">
      <span className={`flex h-10 w-10 items-center justify-center rounded-full ${toneCls}`}>{icon}</span>
      <p className="mt-3 text-[13px] text-warm-gray">{label}</p>
      <p className="text-[24px] font-bold tracking-tight text-ink">{value}</p>
    </div>
  );
}

export default async function SuperadminHome() {
  const [{ tenants, paidThisMonth }, demo] = await Promise.all([getSuperOverviewAction(), getDemoAction()]);
  const active = tenants.filter((t) => tenantAccess(t) === 'ok');
  const expiring = tenants.filter((t) => {
    const d = daysLeft(t.expires_at);
    return d !== null && d >= 0 && d <= 7;
  });
  const mrr = active.filter((t) => !t.is_trial).reduce((s, t) => s + Number(t.monthly_price || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-ink">Mijozlar</h1>
          <p className="text-[15px] text-warm-gray">Merko'dan foydalanayotgan bizneslar</p>
        </div>
        <Link
          href="/superadmin/new"
          className="flex h-12 items-center gap-2 rounded-full bg-rose px-5 text-[16px] font-semibold text-white active:scale-[0.98]"
        >
          <Plus size={20} />
          <span className="hidden sm:inline">Yangi mijoz</span>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users size={20} />} label="Faol mijozlar" value={`${active.length} / ${tenants.length}`} />
        <Stat icon={<Store size={20} />} label="Do'konlar" value={String(tenants.reduce((s, t) => s + t.stores, 0))} tone="sage" />
        <Stat icon={<Wallet size={20} />} label="Oylik daromad (reja)" value={`${formatNumber(mrr)}`} tone="sage" />
        <Stat icon={<AlertTriangle size={20} />} label="7 kunda tugaydi" value={String(expiring.length)} tone="amber" />
      </div>
      <p className="px-1 text-[13px] text-warm-gray">Shu oy tushgan to'lovlar: {formatNumber(paidThisMonth)} so'm</p>

      <DemoCard demo={demo} />

      <div className="overflow-hidden rounded-[24px] bg-surface">
        {tenants.length === 0 && <p className="px-5 py-10 text-center text-warm-gray">Hali mijoz yo'q</p>}
        {tenants.map((t, i) => {
          const access = tenantAccess(t);
          const d = daysLeft(t.expires_at);
          const badge =
            access === 'blocked'
              ? { txt: 'Bloklangan', cls: 'bg-danger/[0.12] text-danger' }
              : access === 'expired'
                ? { txt: 'Muddati o\'tgan', cls: 'bg-danger/[0.12] text-danger' }
                : t.is_trial
                  ? { txt: `Sinov${d !== null ? `, ${d} kun` : ''}`, cls: 'bg-rose/[0.12] text-rose' }
                  : d !== null && d <= 7
                  ? { txt: `${d} kun qoldi`, cls: 'bg-amber/[0.15] text-amber' }
                  : { txt: 'Faol', cls: 'bg-sage/[0.12] text-sage' };
          return (
            <Link
              key={t.id}
              href={`/superadmin/${t.id}`}
              className={`flex items-center gap-3.5 px-5 py-4 active:bg-ink/[0.03] ${i ? 'border-t border-ink/[0.06]' : ''}`}
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose text-[17px] font-semibold text-white">
                {t.name.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[17px] font-semibold text-ink">{t.name}</p>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold ${badge.cls}`}>{badge.txt}</span>
                  {t.modules?.priority_support === true && (
                    <span className="shrink-0 rounded-full bg-amber/[0.15] px-2 py-0.5 text-[12px] font-semibold text-amber">Ustuvor yordam</span>
                  )}
                </div>
                <p className="truncate text-[14px] text-warm-gray">
                  {t.slug}.{BASE_DOMAIN} · {t.plan_name}{(t as any).billing_period === 'yearly' ? ' (yillik)' : ''}
                  {(() => { const n = MODULES.filter((m) => t.modules?.[m.key] === true && !moduleInPlan(m.key, t.plan_name)).length; return n ? ` + ${n} qo'shimcha` : ''; })()} · {t.stores}/{t.max_stores} do'kon · {t.users} xodim
                </p>
                <p className="truncate text-[13px] text-warm-gray/80">
                  30 kun: {t.orders30} ta savdo · {formatNumber(t.revenue30)} so'm
                  {t.expires_at ? ` · muddati ${t.expires_at.split('-').reverse().join('.')}` : ''}
                </p>
              </div>
              <ChevronRight size={20} className="shrink-0 text-ink/30" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
