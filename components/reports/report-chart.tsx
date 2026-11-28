'use client';

import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

const COLORS = {
  rose: '#5856D6',
  sage: '#5B7B6C',
  amber: '#C97A2B',
  warmGray: '#6B6560',
};

type DataPoint = Record<string, string | number>;

export function ReportLineChart({
  data,
  xKey,
  yKey,
  color = 'rose',
  height = 260,
}: {
  data: DataPoint[];
  xKey: string;
  yKey: string;
  color?: keyof typeof COLORS;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(28,25,23,0.08)" />
        <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: COLORS.warmGray }} />
        <YAxis tick={{ fontSize: 12, fill: COLORS.warmGray }} />
        <Tooltip
          contentStyle={{
            borderRadius: 8,
            border: '1px solid rgba(28,25,23,0.1)',
            fontSize: 13,
          }}
        />
        <Line
          type="monotone"
          dataKey={yKey}
          stroke={COLORS[color]}
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function ReportBarChart({
  data,
  xKey,
  yKey,
  color = 'sage',
  height = 260,
}: {
  data: DataPoint[];
  xKey: string;
  yKey: string;
  color?: keyof typeof COLORS;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(28,25,23,0.08)" />
        <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: COLORS.warmGray }} />
        <YAxis tick={{ fontSize: 12, fill: COLORS.warmGray }} />
        <Tooltip
          contentStyle={{
            borderRadius: 8,
            border: '1px solid rgba(28,25,23,0.1)',
            fontSize: 13,
          }}
        />
        <Bar dataKey={yKey} fill={COLORS[color]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
