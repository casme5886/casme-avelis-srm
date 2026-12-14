'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { cn } from '@/lib/utils';

const toneClasses = {
  success: 'bg-sage text-white',
  error: 'bg-danger text-white',
  info: 'bg-ink text-porcelain',
  alert: 'bg-danger text-white',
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
  const alerts = toasts.filter((x) => x.tone === 'alert');
  const rest = toasts.filter((x) => x.tone !== 'alert');

  return (
    <>
    {alerts.length > 0 && (
      // Tepada, Billz'dagidek: qizil «pill», chapda «!» belgisi — kamera oynasi ustida ham ko'rinadi
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[200] flex flex-col items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top)+10px)] print:hidden">
        {alerts.map((toast) => (
          <div
            key={toast.id}
            role="alert"
            onClick={() => dismissToast(toast.id)}
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[22px] bg-danger px-4 py-3.5 text-white shadow-[0_10px_30px_rgba(220,38,38,0.35)] animate-toast-drop"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[16px] font-extrabold text-danger">!</span>
            <span className="text-[15px] font-semibold leading-snug">{toast.message}</span>
          </div>
        ))}
      </div>
    )}
    {rest.length > 0 && (
    <div className="fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2 print:hidden">
      {rest.map((toast) => (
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
    )}
    </>
  );
}
