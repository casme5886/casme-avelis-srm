import { cn } from '@/lib/utils';
import { forwardRef, type ButtonHTMLAttributes } from 'react';

// iOS uslubidagi tugmalar:
//  primary   — to'liq bo'yalgan (Filled)
//  secondary — och urg'u fonli (Tinted)
//  ghost     — faqat matn (Plain)
//  danger    — qizil, xavfli amal (Destructive)
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const variantClasses: Record<Variant, string> = {
  primary: 'bg-rose text-white hover:brightness-110',
  secondary: 'bg-rose/[0.12] text-rose hover:bg-rose/[0.18]',
  ghost: 'text-rose hover:bg-rose/[0.08]',
  danger: 'bg-danger text-white hover:brightness-110',
};

const sizeClasses: Record<Size, string> = {
  sm: 'h-9 rounded-[10px] px-3.5 text-[15px]',
  md: 'h-11 rounded-xl px-5 text-[16px]',
  lg: 'h-[52px] rounded-[14px] px-6 text-[17px]',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold tracking-[-0.01em] transition-[opacity,filter,background-color] duration-150 active:opacity-60 disabled:pointer-events-none disabled:opacity-40',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
