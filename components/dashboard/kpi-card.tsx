import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/utils/format';

const toneAccentClass = {
  rose: 'bg-rose',
  sage: 'bg-sage',
  amber: 'bg-amber',
};

const toneTextClass = {
  rose: 'text-rose',
  sage: 'text-sage',
  amber: 'text-amber',
};

export function KpiCard({
  label,
  value,
  suffix = 'so\'m',
  tone = 'rose',
  icon,
}: {
  label: string;
  value: number;
  suffix?: string;
  tone?: 'rose' | 'sage' | 'amber';
  icon: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-ink/10 bg-surface p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className={cn('absolute inset-x-0 top-0 h-1', toneAccentClass[tone])} aria-hidden="true" />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-warm-gray">{label}</p>
          <p className={cn('mt-2 font-data text-2xl font-semibold', toneTextClass[tone])}>
            {formatNumber(value)}
            <span className="ml-1 text-sm font-normal text-warm-gray">{suffix}</span>
          </p>
        </div>
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
            tone === 'rose' && 'bg-rose-soft text-rose',
            tone === 'sage' && 'bg-sage-soft text-sage',
            tone === 'amber' && 'bg-amber-soft text-amber'
          )}
          aria-hidden="true"
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
