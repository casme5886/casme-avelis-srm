'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

/** alert — ekran tepasida chiqadigan qizil ogohlantirish (skaner xatolari) */
type ToastTone = 'success' | 'error' | 'info' | 'alert';
type Toast = { id: string; message: string; tone: ToastTone };

type ToastContextValue = {
  toasts: Toast[];
  showToast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Butun ilova uchun bitta Toast provayderi — `app/(dashboard)/layout.tsx`
 * ildizida o'ralgan. Har qanday Client Component `useToast()` orqali
 * xabar chiqara oladi (masalan forma muvaffaqiyati/xatosi uchun —
 * mavjud inline `{error && <p>}` naqshlarini ALMASHTIRISH shart emas,
 * bu — QO'SHIMCHA, ixtiyoriy vosita).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (rawMessage: string, tone: ToastTone = 'info') => {
      // Production'da Next.js server xatosi matnini yashiradi va inglizcha uzun
      // texnik matn chiqaradi — foydalanuvchiga tushunarli qisqa xabar ko'rsatamiz.
      const message = /Server Components render|digest property/i.test(rawMessage)
        ? "Amal bajarilmadi. Qaytadan urinib ko'ring yoki administratorga murojaat qiling."
        : rawMessage;
      const id = crypto.randomUUID();
      // bir xil ogohlantirish ketma-ket skanerlarda ustma-ust yig'ilmasin
      setToasts((prev) => [...(tone === 'alert' ? prev.filter((x) => x.tone !== 'alert') : prev), { id, message, tone }]);
      setTimeout(() => dismissToast(id), tone === 'alert' ? 2600 : 4000);
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast() faqat <ToastProvider> ichida ishlatilishi kerak');
  return ctx;
}
