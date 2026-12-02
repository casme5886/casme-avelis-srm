'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from '@/lib/i18n/language-context';

/**
 * Brauzerning eski `confirm()` oynasi o'rniga iOS uslubidagi tasdiqlash oynasi.
 * Ishlatish:  if (!(await confirmDialog("Kassani o'chirasizmi?"))) return;
 * <ConfirmHost /> ildiz layoutga bir marta qo'yiladi.
 */
type Options = { title?: string; confirmText?: string; cancelText?: string; destructive?: boolean; /** Billz uslubi: pastdan chiqadigan varaq */ sheet?: boolean };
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

type PromptOptions = { title: string; placeholder?: string; confirmText?: string; defaultValue?: string };
type PromptRequest = PromptOptions & { resolve: (v: string | null) => void };
let pushPrompt: ((r: PromptRequest) => void) | null = null;

/** Brauzerning eski `prompt()` oynasi o'rniga — pastdan chiqadigan zamonaviy varaq. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    if (!pushPrompt) {
      resolve(window.prompt(options.title, options.defaultValue ?? ''));
      return;
    }
    pushPrompt({ ...options, resolve });
  });
}

function PromptSheet({ req, onDone }: { req: PromptRequest; onDone: () => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState(req.defaultValue ?? '');
  const finish = (val: string | null) => {
    req.resolve(val);
    onDone();
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center px-5 pt-[22vh]" role="dialog" aria-modal="true" aria-label={req.title}>
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => finish(null)} aria-hidden="true" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim()) finish(v.trim());
        }}
        className="relative w-full max-w-sm rounded-[26px] bg-surface px-5 pb-5 pt-5 shadow-2xl animate-scale-in"
      >
        <p className="text-center text-[19px] font-bold text-ink">{req.title}</p>
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder={req.placeholder ?? t('pr_name_ph')}
          className="mt-4 h-12 w-full rounded-xl bg-ink/[0.06] px-4 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/40"
        />
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => finish(null)} className="h-12 rounded-full bg-ink/[0.06] text-[16px] font-semibold text-ink/70">
            {t('cancel')}
          </button>
          <button type="submit" disabled={!v.trim()} className="h-12 rounded-full bg-rose text-[16px] font-semibold text-white disabled:opacity-40">
            {req.confirmText ?? t('pr_add')}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ConfirmHost() {
  const { t } = useTranslation();
  const [req, setReq] = useState<Request | null>(null);
  const [preq, setPreq] = useState<PromptRequest | null>(null);

  useEffect(() => {
    push = (r) => setReq(r);
    pushPrompt = (r) => setPreq(r);
    return () => {
      push = null;
      pushPrompt = null;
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

  if (preq) return <PromptSheet req={preq} onDone={() => setPreq(null)} />;
  if (!req) return null;

  if (req.sheet) {
    return (
      <div className="fixed inset-0 z-[100] flex items-end justify-center" role="alertdialog" aria-modal="true">
        <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => answer(false)} aria-hidden="true" />
        <div
          className="relative w-full max-w-lg rounded-t-[36px] bg-surface px-4 pt-8 text-center shadow-2xl animate-slide-up"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.5rem)' }}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500 text-[24px] font-bold text-white">?</div>
          {req.title && <p className="mt-4 text-[22px] font-bold text-ink">{req.title}</p>}
          <p className="mt-4 text-[17px] text-ink/70">{req.message}</p>
          <div className="mt-8 space-y-3">
            <button
              type="button"
              autoFocus
              onClick={() => answer(true)}
              className="h-16 w-full rounded-2xl bg-ink/[0.05] text-[17px] font-medium text-ink active:bg-ink/10"
            >
              {req.confirmText ?? t('confirm_yes')}
            </button>
            <button
              type="button"
              onClick={() => answer(false)}
              className="h-16 w-full rounded-2xl bg-ink/[0.05] text-[17px] font-medium text-ink active:bg-ink/10"
            >
              {req.cancelText ?? t('cancel')}
            </button>
          </div>
        </div>
      </div>
    );
  }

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
