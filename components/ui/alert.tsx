import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';

type Tone = 'info' | 'success' | 'warning' | 'danger';

const toneClasses: Record<Tone, string> = {
  info: 'bg-rose-soft text-rose border-rose/20',
  success: 'bg-sage-soft text-sage border-sage/20',
  warning: 'bg-amber-soft text-amber border-amber/20',
  danger: 'bg-danger-soft text-danger border-danger/20',
};

const toneIcon: Record<Tone, string> = {
  info: 'ℹ️',
  success: '✅',
  warning: '⚠️',
  danger: '⛔',
};

export function Alert({
  tone = 'info',
  title,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: Tone; title?: string }) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-2 rounded-lg border px-4 py-3 text-sm', toneClasses[tone], className)}
      {...props}
    >
      <span aria-hidden="true">{toneIcon[tone]}</span>
      <div>
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}
      </div>
    </div>
  );
}
