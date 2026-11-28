import { cn } from '@/lib/utils';
import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes } from 'react';

// iOS uslubi: kulrang to'ldirilgan maydon, chegarasiz, fokusda urg'u halqasi.
const fieldBase =
  'w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[16px] text-ink outline-none transition-[box-shadow,background-color] placeholder:text-warm-gray focus:bg-surface focus:ring-2 focus:ring-rose/40 disabled:cursor-not-allowed disabled:opacity-50';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid}
      className={cn(fieldBase, invalid && 'ring-2 ring-danger/50 focus:ring-danger/60', className)}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(({ className, invalid, ...props }, ref) => (
  <textarea
    ref={ref}
    aria-invalid={invalid}
    className={cn(fieldBase, 'resize-y', invalid && 'ring-2 ring-danger/50 focus:ring-danger/60', className)}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  ({ className, invalid, ...props }, ref) => (
    <select
      ref={ref}
      aria-invalid={invalid}
      className={cn(fieldBase, 'cursor-pointer', invalid && 'ring-2 ring-danger/50 focus:ring-danger/60', className)}
      {...props}
    />
  )
);
Select.displayName = 'Select';

/** Label + input + xato/yordam matni — birga ishlatish uchun qulay wrapper. */
export function FormControl({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  const errorId = `${htmlFor}-error`;
  const hintId = `${htmlFor}-hint`;

  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block px-1 text-[13px] font-medium uppercase tracking-wide text-warm-gray">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-warm-gray">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
