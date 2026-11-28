import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';

type Tone = 'neutral' | 'positive' | 'warning' | 'accent';

const toneClasses: Record<Tone, string> = {
  neutral: 'bg-warm-gray-soft text-warm-gray',
  positive: 'bg-sage-soft text-sage',
  warning: 'bg-amber-soft text-amber',
  accent: 'bg-rose-soft text-rose',
};

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
        toneClasses[tone],
        className
      )}
      {...props}
    />
  );
}
