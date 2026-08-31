import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/utils/format';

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
    <div className="relative overflow-hidden rounded-2xl border border-ink/10 bg-surface p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5">
      <div className="flex items-start justify-end gap-2">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
            tone === 'rose' && 'bg-rose-soft text-rose',
            tone === 'sage' && 'bg-sage-soft text-sage',
            tone === 'amber' && 'bg-amber-soft text-amber'
          )}
          aria-hidden="true"
        >
          {icon}
        </div>
      </div>
      <p className="mt-3 text-xs font-medium uppercase tracking-wide text-warm-gray">{label}</p>
      <p className={cn('mt-1 font-data text-xl font-semibold sm:text-2xl', toneTextClass[tone])}>
        {formatNumber(value)}
        <span className="ml-1 text-xs font-normal text-warm-gray sm:text-sm">{suffix}</span>
      </p>
    </div>
  );
}
