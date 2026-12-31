'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { closeAccountingPeriodAction, reopenAccountingPeriodAction } from '@/lib/actions/accounting';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

export function PeriodActions({
  periodId,
  status,
  isAdmin,
  periodEnd,
}: {
  periodId: string;
  status: 'open' | 'closed';
  isAdmin: boolean;
  periodEnd?: string;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [showReopenForm, setShowReopenForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  if (!isAdmin) {
    return <p className="text-xs text-warm-gray">{t('admin_only_period')}</p>;
  }

  async function handleClose() {
    // ✅ YANGI: agar davr BUGUNGI (yoki kelajakdagi) sanani qamrab
    // olsa, maxsus ogohlantirish — chunki yopilgach, o'sha kunlarda
    // SOTUV QILIB BO'LMAYDI (guard_closed_period_write trigger'i).
    const today = new Date().toISOString().slice(0, 10);
    const includesToday = periodEnd ? periodEnd >= today : false;
    const message = includesToday ? t('confirm_close_period_includes_today') : t('confirm_close_period');
    if (!await confirmDialog(message)) {
      return;
    }
    setError(null);
    setIsPending(true);
    try {
      await closeAccountingPeriodAction(periodId);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  async function handleReopen() {
    setError(null);
    if (reason.trim().length < 5) {
      setError(t('reopen_reason_short'));
      return;
    }
    setIsPending(true);
    try {
      await reopenAccountingPeriodAction({ periodId, reason });
      setShowReopenForm(false);
      setReason('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-700">{error}</p>}

      {status === 'open' && (
        <>
          {periodEnd && periodEnd >= new Date().toISOString().slice(0, 10) ? (
            <p className="text-xs text-warm-gray">
              {t('period_not_yet_closable')} ({periodEnd})
            </p>
          ) : (
            <Button size="sm" variant="secondary" onClick={handleClose} disabled={isPending}>
              {t('close_period_button')}
            </Button>
          )}
        </>
      )}

      {status === 'closed' && !showReopenForm && (
        <Button size="sm" variant="danger" onClick={() => setShowReopenForm(true)}>
          {t('reopen_button')}
        </Button>
      )}

      {status === 'closed' && showReopenForm && (
        <div className="space-y-2">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('reopen_reason_placeholder')}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setShowReopenForm(false)}>
              {t('cancel')}
            </Button>
            <Button size="sm" variant="danger" onClick={handleReopen} disabled={isPending}>
              {t('confirm_button')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
