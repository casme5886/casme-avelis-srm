'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { issueGiftCardAction } from '@/lib/actions/commerce';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/products/form-fields';

export function IssueGiftCardForm() {
  const router = useRouter();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setIsSubmitting(true);

    try {
      await issueGiftCardAction({
        code: (formData.get('code') as string).toUpperCase(),
        initialBalance: Number(formData.get('initialBalance')),
        expiresAt: (formData.get('expiresAt') as string) || undefined,
      });
      router.push('/gift-cards');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <Field label={t('code')} name="code" hint={`${t('eg_prefix')} GIFT-2026-0001`} required />
      <Field label={t('initial_balance')} name="initialBalance" type="number" required />
      <Field label={t('expires_at')} name="expiresAt" type="datetime-local" hint={t('hint_optional')} />

      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="flex justify-end gap-2 pt-2 max-sm:[&>*]:flex-1">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('creating') : t('issue_gift_card_button')}
        </Button>
      </div>
    </form>
  );
}
