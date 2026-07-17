'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { openAccountingPeriodAction } from '@/lib/actions/accounting';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

export function OpenPeriodForm() {
  const router = useRouter();
  const { t } = useTranslation();
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    setError(null);
    if (!periodStart || !periodEnd) {
      setError(t('dates_required'));
      return;
    }

    setIsPending(true);
    try {
      await openAccountingPeriodAction({ periodStart, periodEnd });
      setPeriodStart('');
      setPeriodEnd('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label className="mb-1 block text-xs text-warm-gray">{t('date_start')}</label>
        <input
          type="date"
          value={periodStart}
          onChange={(e) => setPeriodStart(e.target.value)}
          className="rounded border border-ink/10 px-3 py-2 text-sm font-data outline-none focus:border-rose"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-warm-gray">{t('date_end')}</label>
        <input
          type="date"
          value={periodEnd}
          onChange={(e) => setPeriodEnd(e.target.value)}
          className="rounded border border-ink/10 px-3 py-2 text-sm font-data outline-none focus:border-rose"
        />
      </div>
      <Button size="sm" onClick={handleSubmit} disabled={isPending}>
        {isPending ? t('period_opening') : t('open_period_button')}
      </Button>
      {error && <p className="w-full text-sm text-red-700">{error}</p>}
    </div>
  );
}
