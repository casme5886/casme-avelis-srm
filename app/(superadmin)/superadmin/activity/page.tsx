import Link from 'next/link';
import { getActivityAction } from '@/lib/actions/superadmin';
import { formatNumber } from '@/lib/utils/format';

export const dynamic = 'force-dynamic';

const HEALTH = {
  active: { label: 'Faol', cls: 'bg-sage/[0.12] text-sage' },
  slow: { label: 'Sustlashgan', cls: 'bg-amber/[0.15] text-amber' },
  stopped: { label: "To'xtagan", cls: 'bg-danger/[0.12] text-danger' },
  never: { label: 'Boshlamagan', cls: 'bg-ink/[0.07] text-warm-gray' },
} as const;

function ago(d: string | null) {
  if (!d) return '—';
  const days = Math.floor((Date.now() - Date.parse(d)) / 86400000);
  if (days <= 0) return 'bugun';
  if (days === 1) return 'kecha';
  return `${days} kun oldin`;
}

export default async function ActivityPage() {
  const rows = await getActivityAction();
  const order = { stopped: 0, never: 1, slow: 2, active: 3 } as const;
  rows.sort((a, b) => order[a.health] - order[b.health]);
  const counts = (h: keyof typeof HEALTH) => rows.filter((r) => r.health === h).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Faollik</h1>
        <p className="text-[15px] text-warm-gray">Qaysi biznes ishlayapti, qaysi biri to&apos;xtab qolgan — vaqtida qo&apos;ng&apos;iroq qilish uchun</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(Object.keys(HEALTH) as (keyof typeof HEALTH)[]).map((h) => (
          <div key={h} className="rounded-[22px] bg-surface p-4">
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${HEALTH[h].cls}`}>{HEALTH[h].label}</span>
            <p className="mt-3 text-[26px] font-bold text-ink tabular-nums">{counts(h)}</p>
          </div>
        ))}
      </div>
      <p className="px-1 text-[13px] text-warm-gray">
        Faol — oxirgi 3 kunda kirgan yoki sotgan; sustlashgan — 4–13 kun; to&apos;xtagan — 14 kundan ko&apos;p (ketish xavfi — darhol
        qo&apos;ng&apos;iroq qiling). Sozlash — 6 qadam: kompaniya ma&apos;lumoti, mahsulot, qoldiq, xodim, birinchi savdo, Telegram; ustiga
        olib borsangiz qolgan qadamlar chiqadi.
      </p>

      <div className="overflow-x-auto rounded-[24px] bg-surface">
        <table className="w-full min-w-[880px] text-[14px]">
          <thead>
            <tr className="text-left text-[12px] text-warm-gray">
              <th className="px-5 py-3 font-medium">Biznes</th>
              <th className="px-3 py-3 font-medium">Holat</th>
              <th className="px-3 py-3 font-medium">Sozlash</th>
              <th className="px-3 py-3 text-right font-medium">Savdo 7 / 30 kun</th>
              <th className="px-3 py-3 text-right font-medium">Mahsulot</th>
              <th className="px-3 py-3 text-right font-medium">Mijoz</th>
              <th className="px-3 py-3 text-right font-medium">Xodim</th>
              <th className="px-3 py-3 font-medium">Oxirgi kirish</th>
              <th className="px-5 py-3 font-medium">Oxirgi savdo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-ink/[0.06]">
                <td className="px-5 py-3">
                  <Link href={`/superadmin/${r.id}`} className="font-semibold text-ink hover:text-rose">
                    {r.name}
                  </Link>
                  <p className="text-[12px] text-warm-gray">
                    {r.plan_name}
                    {r.is_trial ? ', sinov' : ''}
                    {r.contact_phone ? (
                      <>
                        {' · '}
                        <a href={`tel:${r.contact_phone}`} className="text-rose">
                          {r.contact_phone}
                        </a>
                      </>
                    ) : null}
                  </p>
                </td>
                <td className="px-3 py-3">
                  <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold ${HEALTH[r.health].cls}`}>{HEALTH[r.health].label}</span>
                </td>
                <td className="px-3 py-3">
                  {(() => {
                    const done = r.setup.filter((s) => s.done).length;
                    const pct = Math.round((done / r.setup.length) * 100);
                    const missing = r.setup.filter((s) => !s.done).map((s) => '• ' + s.label).join('\n');
                    return (
                      <div className="w-[110px]" title={missing ? `Qilinmagan:\n${missing}` : "Hammasi sozlangan"}>
                        <div className="flex items-center justify-between text-[12px]">
                          <span className={`font-semibold ${pct === 100 ? 'text-sage' : pct >= 50 ? 'text-amber' : 'text-danger'}`}>{pct}%</span>
                          <span className="text-warm-gray">
                            {done}/{r.setup.length}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                          <div className={`h-full rounded-full ${pct === 100 ? 'bg-sage' : pct >= 50 ? 'bg-amber' : 'bg-danger'}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })()}
                </td>
                <td className="px-3 py-3 text-right tabular-nums text-ink">
                  {formatNumber(r.orders7)} / {formatNumber(r.orders30)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums text-ink">{formatNumber(r.products)}</td>
                <td className="px-3 py-3 text-right tabular-nums text-ink">{formatNumber(r.customers)}</td>
                <td className="px-3 py-3 text-right tabular-nums text-ink">{r.staff}</td>
                <td className="px-3 py-3 text-warm-gray">{ago(r.lastLogin)}</td>
                <td className="px-5 py-3 text-warm-gray">{ago(r.lastOrderAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
