'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { cn } from '@/lib/utils';

const toneClasses = {
  success: 'bg-sage text-white',
  error: 'bg-danger text-white',
  info: 'bg-ink text-porcelain',
};

/**
 * `ToastProvider`ning ichida, dashboard layout ildizida bir marta
 * render qilinadi. Ekranning pastki-o'ng burchagida to'planadi
 * (mobil ekranda — pastda, kenglik bo'yicha).
 */
export function Toaster() {
  const { t } = useTranslation();
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2 print:hidden">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={cn(
            'flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm shadow-lg animate-slide-up',
            toneClasses[toast.tone]
          )}
        >
          <span>{toast.message}</span>
          <button
            onClick={() => dismissToast(toast.id)}
            aria-label={t('close')}
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
