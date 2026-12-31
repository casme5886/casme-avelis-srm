'use client';

import { useState } from 'react';
import { checkGiftCardBalanceAction } from '@/lib/actions/commerce';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatNumber } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function GiftCardBalanceCheck() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof checkGiftCardBalanceAction>> | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  async function handleCheck() {
    setError(null);
    setResult(null);
    if (!code.trim()) return;

    setIsPending(true);
    try {
      const data = await checkGiftCardBalanceAction(code);
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex-1">
        <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('check_code')}</label>
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="GIFT-2026-0001"
          className="w-full max-w-xs rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        />
      </div>
      <Button size="sm" variant="secondary" onClick={handleCheck} disabled={isPending}>
        {t('check_button')}
      </Button>

      {error && <p className="text-sm text-red-700">{error}</p>}
      {result && !result.found && <Badge tone="warning">{t('not_found')}</Badge>}
      {result?.found && (
        <div className="flex items-center gap-2 text-sm">
          <span className="font-data font-medium">
            {formatNumber(Number(result.remaining_balance))} {result.currency_code}
          </span>
          <Badge tone={result.isUsable ? 'positive' : 'neutral'}>
            {result.isUsable ? t('usable') : result.status}
          </Badge>
        </div>
      )}
    </div>
  );
}
