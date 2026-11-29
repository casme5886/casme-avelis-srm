'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, X, CreditCard } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';
import { Button } from '@/components/ui/button';

type PaymentMethod = { id: string; code: string; display_name: string };
export type PaymentSplit = { type: string; amount: number };

const FUNCTION_KEYS = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9'];

export function PosPaymentScreen({
  total,
  paymentMethods,
  onBack,
  onConfirm,
  isSubmitting,
}: {
  total: number;
  paymentMethods: PaymentMethod[];
  onBack: () => void;
  onConfirm: (payments: PaymentSplit[]) => void;
  isSubmitting: boolean;
}) {
  const { t } = useTranslation();
  const [splits, setSplits] = useState<PaymentSplit[]>([]);

  const paidSoFar = useMemo(() => splits.reduce((s, p) => s + p.amount, 0), [splits]);
  const remaining = Math.round((total - paidSoFar) * 100) / 100;

  // ✅ Har bir to'lov turiga F1-F9 klaviatura yorlig'i biriktiriladi —
  // Billz kabi tezkor tanlash uchun. Bosilganda QOLGAN summa shu turga
  // to'liq qo'shiladi (agar allaqachon bo'lsa — miqdorini yangilaydi).
  function selectMethod(code: string) {
    if (remaining <= 0) return;
    setSplits((prev) => {
      const existing = prev.find((p) => p.type === code);
      if (existing) {
        return prev.map((p) => (p.type === code ? { ...p, amount: p.amount + remaining } : p));
      }
      return [...prev, { type: code, amount: remaining }];
    });
  }

  function removeSplit(code: string) {
    setSplits((prev) => prev.filter((p) => p.type !== code));
  }

  function updateSplitAmount(code: string, value: string) {
    const amt = Number(value);
    setSplits((prev) => prev.map((p) => (p.type === code ? { ...p, amount: Number.isFinite(amt) ? amt : 0 } : p)));
  }

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      const idx = FUNCTION_KEYS.indexOf(e.key);
      if (idx >= 0 && paymentMethods[idx]) {
        e.preventDefault();
        selectMethod(paymentMethods[idx].code);
      }
      if (e.key === 'Escape') onBack();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat mount'da ulanadi
  }, [paymentMethods, remaining]);

  const canConfirm = splits.length > 0 && Math.abs(remaining) < 0.01 && !isSubmitting;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface animate-fade-in">
      <div className="flex items-center justify-between border-b border-ink/10 px-6 py-4">
        <Button variant="secondary" onClick={onBack} disabled={isSubmitting}>
          <ArrowLeft size={15} className="mr-1.5" />
          {t('back_button')}
        </Button>
        <Button onClick={() => onConfirm(splits)} disabled={!canConfirm} className="min-w-[140px]">
          {isSubmitting ? t('pos_processing') : t('pos_pay_cash')}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-3xl space-y-8">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-warm-gray">{t('total_to_pay')}</p>
              <p className="font-display text-3xl font-medium">{formatNumber(total)} {t('som')}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-warm-gray">{t('amount_due')}</p>
              <p className={`font-display text-3xl font-medium ${remaining > 0.01 ? 'text-ink' : 'text-sage'}`}>
                {formatNumber(Math.max(remaining, 0))} {t('som')}
              </p>
            </div>
          </div>

          <div>
            <p className="mb-3 text-xs text-warm-gray">{t('tap_or_key_to_add')}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {paymentMethods.map((pm, i) => (
                <button
                  key={pm.id}
                  onClick={() => selectMethod(pm.code)}
                  disabled={remaining <= 0}
                  className="flex items-center justify-between rounded-xl border border-ink/10 bg-white px-4 py-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
                >
                  <span className="flex items-center gap-2.5 font-medium text-ink">
                    <CreditCard size={16} className="text-warm-gray" />
                    {pm.display_name}
                  </span>
                  {FUNCTION_KEYS[i] && (
                    <span className="rounded border border-ink/15 px-1.5 py-0.5 text-[11px] font-medium text-warm-gray">
                      {FUNCTION_KEYS[i]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {splits.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {splits.map((s) => {
                const pm = paymentMethods.find((m) => m.code === s.type);
                return (
                  <div
                    key={s.type}
                    className="rounded-xl border-2 border-rose bg-rose-soft/30 px-4 py-3.5 animate-slide-up"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-sm font-medium text-ink">{pm?.display_name ?? s.type}</span>
                      <button
                        onClick={() => removeSplit(s.type)}
                        aria-label={t('pos_remove')}
                        className="text-danger hover:opacity-70"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <input
                      type="number"
                      value={s.amount}
                      onChange={(e) => updateSplitAmount(s.type, e.target.value)}
                      className="w-full bg-transparent font-data text-lg font-semibold text-ink outline-none"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
