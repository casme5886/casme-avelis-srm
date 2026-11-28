'use client';

import { useId } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { formatNumber } from '@/lib/utils/format';

type Point = { label: string; revenue: number; date?: string };

const WEEKDAYS: Record<string, string[]> = {
  uz: ['ya', 'du', 'se', 'ch', 'pa', 'ju', 'sh'],
  ru: ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'],
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
};

/** 7 000 000 -> "7M", 5 250 000 -> "5.25M", 850 000 -> "850K" */
function compact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${+(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${+(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${+(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

/**
 * Bosh sahifadagi savdo grafigi: silliq egri chiziq, ostida yumshoq bo'yoq,
 * o'ngda qisqa summalar (1.75M, 3.5M ...), pastda hafta kuni + sana.
 */
export function SalesChart({
  data,
  language,
  height = 220,
}: {
  data: Point[];
  language: 'uz' | 'ru' | 'en';
  height?: number;
}) {
  const id = useId().replace(/:/g, '');
  const max = Math.max(0, ...data.map((d) => d.revenue));
  // Y o'qi: 0 dan yaxlitlangan maksimumgacha 4 ta teng bo'lak.
  const step = niceStep(max / 4);
  const top = step * 4 || 4;
  const ticks = [0, step, step * 2, step * 3, top];
  const weekdays = WEEKDAYS[language] ?? WEEKDAYS.uz;
  const twoLine = data.some((d) => d.date);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`stroke-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="rgb(var(--rose))" />
          </linearGradient>
          <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--rose))" stopOpacity={0.18} />
            <stop offset="100%" stopColor="rgb(var(--rose))" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="rgb(var(--ink) / 0.07)" />
        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          interval="preserveStartEnd"
          height={twoLine ? 40 : 24}
          tick={({ x, y, payload, index }: any) => {
            const p = data[index];
            const wd = p?.date ? weekdays[new Date(`${p.date}T00:00:00Z`).getUTCDay()] : null;
            return (
              <g transform={`translate(${x},${y + 4})`}>
                {wd && (
                  <text textAnchor="middle" dy={10} fontSize={12} fill="rgb(var(--warm-gray))">
                    {wd}
                  </text>
                )}
                <text textAnchor="middle" dy={wd ? 26 : 10} fontSize={11} fill="rgb(var(--warm-gray))">
                  {payload.value}
                </text>
              </g>
            );
          }}
        />
        <YAxis
          orientation="right"
          axisLine={false}
          tickLine={false}
          width={46}
          domain={[0, top]}
          ticks={ticks}
          tickFormatter={compact}
          tick={{ fontSize: 11, fill: 'rgb(var(--warm-gray))' }}
        />
        <Tooltip
          cursor={{ stroke: 'rgb(var(--rose) / 0.3)' }}
          formatter={(v: number) => [`${formatNumber(v)} UZS`, '']}
          separator=""
          contentStyle={{
            borderRadius: 10,
            border: '1px solid rgb(var(--ink) / 0.1)',
            background: 'rgb(var(--surface))',
            color: 'rgb(var(--ink))',
            fontSize: 13,
          }}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke={`url(#stroke-${id})`}
          strokeWidth={3}
          fill={`url(#fill-${id})`}
          dot={false}
          activeDot={{ r: 5, fill: 'rgb(var(--rose))', stroke: 'rgb(var(--surface))', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const nice = norm <= 1 ? 1 : norm <= 1.75 ? 1.75 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return nice * mag;
}
