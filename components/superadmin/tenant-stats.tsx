import { formatNumber } from '@/lib/utils/format';

type Stats = {
  days: { date: string; total: number; count: number }[];
  total30: number;
  orders30: number;
  products: number;
  customers: number;
  staff: number;
  stores: number;
};

/** Biznes kartasi: 30 kunlik kunlik savdo grafigi va asosiy raqamlar. */
export function TenantStats({ s }: { s: Stats }) {
  const max = Math.max(1, ...s.days.map((d) => d.total));
  const W = 600;
  const H = 140;
  const bw = W / s.days.length;
  return (
    <section className="mx-auto max-w-3xl overflow-hidden rounded-[24px] bg-surface">
      <div className="flex flex-wrap items-end justify-between gap-2 px-5 pt-4">
        <div>
          <p className="text-[13px] text-warm-gray">Savdo, oxirgi 30 kun</p>
          <p className="text-[26px] font-bold tabular-nums text-ink">
            {formatNumber(s.total30)} <span className="text-[15px] font-medium text-warm-gray">so&apos;m · {formatNumber(s.orders30)} ta chek</span>
          </p>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="mt-2 w-full px-3" role="img" aria-label="Kunlik savdo">
        <line x1="0" x2={W} y1={H} y2={H} stroke="currentColor" className="text-ink/10" />
        {s.days.map((d, i) => {
          const h = d.total > 0 ? Math.max(3, (d.total / max) * (H - 8)) : 0;
          const x = i * bw + 2;
          return (
            <g key={d.date}>
              <rect x={i * bw} y={0} width={bw} height={H} fill="transparent">
                <title>{`${d.date.split('-').reverse().join('.')}: ${formatNumber(d.total)} so'm, ${d.count} ta chek`}</title>
              </rect>
              {h > 0 && (
                <rect x={x} y={H - h} width={Math.max(2, bw - 4)} height={h} rx={Math.min(4, (bw - 4) / 2)} fill="#4745DB" pointerEvents="none" />
              )}
              {i % 7 === 0 && (
                <text x={x + (bw - 4) / 2} y={H + 14} textAnchor="middle" className="fill-warm-gray text-[10px]">
                  {d.date.slice(8, 10)}.{d.date.slice(5, 7)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="grid grid-cols-4 border-t border-ink/[0.06]">
        {[
          ['Mahsulot', s.products],
          ['Mijoz', s.customers],
          ['Xodim', s.staff],
          ["Do'kon", s.stores],
        ].map(([k, v], i) => (
          <div key={k as string} className={`px-4 py-3 ${i ? 'border-l border-ink/[0.06]' : ''}`}>
            <p className="text-[12px] text-warm-gray">{k}</p>
            <p className="text-[18px] font-bold tabular-nums text-ink">{formatNumber(v as number)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
