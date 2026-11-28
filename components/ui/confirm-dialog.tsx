'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from '@/lib/i18n/language-context';

/**
 * Brauzerning eski `confirm()` oynasi o'rniga iOS uslubidagi tasdiqlash oynasi.
 * Ishlatish:  if (!(await confirmDialog("Kassani o'chirasizmi?"))) return;
 * <ConfirmHost /> ildiz layoutga bir marta qo'yiladi.
 */
type Options = { title?: string; confirmText?: string; cancelText?: string; destructive?: boolean };
type Request = Options & { message: string; resolve: (v: boolean) => void };

let push: ((r: Request) => void) | null = null;

export function confirmDialog(message: string, options: Options = {}): Promise<boolean> {
  return new Promise((resolve) => {
    if (!push) {
      resolve(window.confirm(message));
      return;
    }
    push({ destructive: true, ...options, message, resolve });
  });
}

export function ConfirmHost() {
  const { t } = useTranslation();
  const [req, setReq] = useState<Request | null>(null);

  useEffect(() => {
    push = (r) => setReq(r);
    return () => {
      push = null;
    };
  }, []);

  useEffect(() => {
    if (!req) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') answer(false);
      if (e.key === 'Enter') answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req]);

  function answer(v: boolean) {
    req?.resolve(v);
    setReq(null);
  }

  if (!req) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-8">
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => answer(false)} aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        className="relative w-full max-w-[290px] overflow-hidden rounded-[16px] bg-surface/95 text-center shadow-2xl backdrop-blur-xl animate-scale-in"
      >
        <div className="px-5 pb-4 pt-5">
          {req.title && <p className="text-[17px] font-semibold text-ink">{req.title}</p>}
          <p className={`text-[14px] leading-snug text-ink/80 ${req.title ? 'mt-1' : 'text-[16px] font-medium text-ink'}`}>
            {req.message}
          </p>
        </div>
        <div className="grid grid-cols-2 border-t border-ink/[0.12]">
          <button
            type="button"
            onClick={() => answer(false)}
            className="h-12 border-r border-ink/[0.12] text-[17px] text-rose outline-none active:bg-ink/[0.06]"
          >
            {req.cancelText ?? t('cancel')}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => answer(true)}
            className={`h-12 text-[17px] font-semibold outline-none active:bg-ink/[0.06] ${req.destructive ? 'text-danger' : 'text-rose'}`}
          >
            {req.confirmText ?? t('confirm_yes')}
          </button>
        </div>
      </div>
    </div>
  );
}
