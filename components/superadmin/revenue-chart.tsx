'use client';

import { useState } from 'react';
import { formatNumber } from '@/lib/utils/format';

/** Bitta qatorli ustun diagramma: oylik tushum (bitta rang, nozik ustunlar, hover tooltip). */
export function RevenueChart({ months }: { months: { key: string; label: string; total: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...months.map((m) => m.total), 1);
  if (months.every((m) => m.total === 0)) {
    return <p className="py-10 text-center text-[15px] text-warm-gray">Hali to&apos;lov kiritilmagan. Mijoz sahifasida «To&apos;lov qo&apos;shish» orqali kiritilgan to&apos;lovlar shu yerda ko&apos;rinadi.</p>;
  }
  const nice = (() => {
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    return Math.ceil(max / p) * p;
  })();
  const ticks = [0, nice / 2, nice];

  return (
    <div className="mt-4">
      <div className="relative h-[220px] pl-14">
        {ticks.map((v) => (
          <div key={v} className="absolute left-14 right-0 border-t border-ink/[0.07]" style={{ bottom: `${(v / nice) * 100}%` }}>
            <span className="absolute -left-14 -translate-y-1/2 text-[12px] tabular-nums text-warm-gray">{v >= 1e6 ? `${formatNumber(v / 1e6)} mln` : formatNumber(v)}</span>
          </div>
        ))}
        <div className="absolute inset-0 left-14 flex items-end gap-[2px]">
          {months.map((m, i) => (
            <div
              key={m.key}
              className="relative flex h-full flex-1 items-end justify-center"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${m.label}: ${formatNumber(m.total)} so'm`}
            >
              <div
                className={`w-full max-w-[28px] rounded-t-[4px] ${hover === i ? 'bg-rose' : 'bg-rose/80'}`}
                style={{ height: `${(m.total / nice) * 100}%`, minHeight: m.total > 0 ? 2 : 0 }}
              />
              {hover === i && (
                <div className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-xl bg-ink px-2.5 py-1.5 text-[12px] text-porcelain shadow-lg" style={{ bottom: `${(m.total / nice) * 100}%` }}>
                  {m.label}: <b className="tabular-nums">{formatNumber(m.total)}</b> so&apos;m
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-[2px] pl-14">
        {months.map((m) => (
          <span key={m.key} className="flex-1 text-center text-[11px] text-warm-gray">
            {m.label.split(' ')[0]}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Oylar bo&apos;yicha tushgan to&apos;lovlar</caption>
        <tbody>
          {months.map((m) => (
            <tr key={m.key}>
              <th>{m.label}</th>
              <td>{m.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
