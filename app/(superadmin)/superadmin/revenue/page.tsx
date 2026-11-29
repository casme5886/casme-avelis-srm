import Link from 'next/link';
import { getRevenueAction } from '@/lib/actions/superadmin';
import { formatNumber } from '@/lib/utils/format';
import { RevenueChart } from '@/components/superadmin/revenue-chart';

export const dynamic = 'force-dynamic';

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[22px] bg-surface p-4">
      <p className="text-[13px] text-warm-gray">{label}</p>
      <p className="mt-1 text-[26px] font-bold tracking-tight text-ink tabular-nums">{value}</p>
      {sub && <p className="text-[13px] text-warm-gray">{sub}</p>}
    </div>
  );
}

export default async function RevenuePage() {
  const r = await getRevenueAction();
  const fmtDate = (d: string) => d.split('-').reverse().join('.');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Daromad</h1>
        <p className="text-[15px] text-warm-gray">Obunalar va tushgan to&apos;lovlar</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Oylik takroriy daromad (MRR)" value={formatNumber(r.mrr)} sub="so'm / oy" />
        <Tile label="To'layotgan mijozlar" value={String(r.paying)} sub={`o'rtacha ${formatNumber(r.arpu)} so'm`} />
        <Tile label="Sinovdagilar" value={String(r.trials)} sub="bepul sinov muddatida" />
        <Tile label="12 oyda tushgan" value={formatNumber(r.yearTotal)} sub="so'm" />
      </div>

      <section className="rounded-[24px] bg-surface p-5">
        <p className="text-[17px] font-semibold text-ink">Oylar bo&apos;yicha tushgan to&apos;lovlar</p>
        <RevenueChart months={r.months} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[24px] bg-surface p-5">
          <p className="text-[17px] font-semibold text-ink">Tariflar bo&apos;yicha</p>
          {r.plans.length === 0 ? (
            <p className="py-6 text-center text-warm-gray">Hali to&apos;layotgan mijoz yo&apos;q</p>
          ) : (
            <table className="mt-3 w-full text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-warm-gray">
                  <th className="pb-2 font-medium">Tarif</th>
                  <th className="pb-2 text-right font-medium">Mijozlar</th>
                  <th className="pb-2 text-right font-medium">MRR, so&apos;m</th>
                </tr>
              </thead>
              <tbody>
                {r.plans.map((p) => (
                  <tr key={p.name} className="border-t border-ink/[0.06]">
                    <td className="py-2.5 text-ink">{p.name}</td>
                    <td className="py-2.5 text-right tabular-nums text-ink">{p.count}</td>
                    <td className="py-2.5 text-right tabular-nums text-ink">{formatNumber(p.mrr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-[24px] bg-surface p-5">
          <p className="text-[17px] font-semibold text-ink">To&apos;lov kutilayotganlar</p>
          {r.expiring.length + r.expired.length === 0 ? (
            <p className="py-6 text-center text-warm-gray">Hammasi o&apos;z vaqtida to&apos;langan</p>
          ) : (
            <div className="mt-2 divide-y divide-ink/[0.06]">
              {[...r.expired, ...r.expiring].map((t: any) => (
                <Link key={t.id} href={`/superadmin/${t.id}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium text-ink">
                      {t.name}
                      {t.is_trial ? <span className="ml-1.5 text-[12px] text-rose">sinov</span> : null}
                    </p>
                    <p className="text-[13px] text-warm-gray">
                      {t.plan_name}, {formatNumber(t.monthly_price)} so&apos;m · {fmtDate(t.expires_at)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                      t.days < 0 ? 'bg-danger/[0.12] text-danger' : 'bg-amber/[0.15] text-amber'
                    }`}
                  >
                    {t.days < 0 ? `${-t.days} kun o'tdi` : t.days === 0 ? 'bugun' : `${t.days} kun qoldi`}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
