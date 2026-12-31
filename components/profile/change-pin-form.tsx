'use client';

import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { setMyPinAction } from '@/lib/actions/employees';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

export function ChangePinForm() {
  const { showToast } = useToast();
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    if (!/^[0-9]{4,6}$/.test(pin)) {
      setError(t('pin_invalid'));
      return;
    }
    setIsSubmitting(true);
    try {
      await setMyPinAction(pin);
      showToast(t('pin_set_success'), 'success');
      setPin('');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm text-warm-gray">
        <KeyRound size={15} />
        {t('pos_pin_hint')}
      </p>
      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder={t('new_pin_placeholder')}
          maxLength={6}
          className="flex-1 rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        />
        <Button onClick={handleSubmit} disabled={isSubmitting}>
          {isSubmitting ? t('saving') : t('save')}
        </Button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
