'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPromotionAction } from '@/lib/actions/commerce';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/products/form-fields';

type Mechanism = 'percent_discount' | 'fixed_discount' | 'buy_x_get_y' | 'free_gift';

const MECHANISM_KEY: Record<Mechanism, TranslationKey> = {
  percent_discount: 'mechanism_percent_full',
  fixed_discount: 'mechanism_fixed_full',
  buy_x_get_y: 'mechanism_buy_x_get_y_full',
  free_gift: 'mechanism_free_gift_full',
};

export function PromotionCreateForm() {
  const router = useRouter();
  const { t } = useTranslation();
  const [mechanism, setMechanism] = useState<Mechanism>('percent_discount');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setIsSubmitting(true);

    try {
      const base = {
        code: formData.get('code') as string,
        name: formData.get('name') as string,
        startsAt: (formData.get('startsAt') as string) || undefined,
        endsAt: (formData.get('endsAt') as string) || undefined,
        usageLimitTotal: formData.get('usageLimitTotal')
          ? Number(formData.get('usageLimitTotal'))
          : undefined,
        usageLimitPerCustomer: formData.get('usageLimitPerCustomer')
          ? Number(formData.get('usageLimitPerCustomer'))
          : undefined,
      };

      let payload: any = { ...base, mechanism };
      if (mechanism === 'percent_discount') {
        payload.discountPercent = Number(formData.get('discountPercent'));
      } else if (mechanism === 'fixed_discount') {
        payload.discountAmount = Number(formData.get('discountAmount'));
      } else if (mechanism === 'buy_x_get_y') {
        payload.buyQuantity = Number(formData.get('buyQuantity'));
        payload.getQuantity = Number(formData.get('getQuantity'));
      } else if (mechanism === 'free_gift') {
        payload.giftProductId = formData.get('giftProductId') as string;
      }

      await createPromotionAction(payload);
      router.push('/promotions');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field label={t('field_promo_code')} name="code" hint={t('hint_promo_code')} required />
        <Field label={t('name')} name="name" required />
      </div>

      <div>
        <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('mechanism_type')}</label>
        <select
          value={mechanism}
          onChange={(e) => setMechanism(e.target.value as Mechanism)}
          className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        >
          {(Object.keys(MECHANISM_KEY) as Mechanism[]).map((value) => (
            <option key={value} value={value}>
              {t(MECHANISM_KEY[value])}
            </option>
          ))}
        </select>
      </div>

      {mechanism === 'percent_discount' && (
        <Field label={t('discount_percent')} name="discountPercent" type="number" required />
      )}
      {mechanism === 'fixed_discount' && (
        <Field label={t('discount_amount')} name="discountAmount" type="number" required />
      )}
      {mechanism === 'buy_x_get_y' && (
        <div className="grid grid-cols-2 gap-4">
          <Field label={t('buy_quantity')} name="buyQuantity" type="number" required />
          <Field label={t('get_quantity')} name="getQuantity" type="number" required />
        </div>
      )}
      {mechanism === 'free_gift' && (
        <Field
          label={t('gift_product_id')}
          name="giftProductId"
          hint={t('hint_gift_product')}
          required
        />
      )}

      <div className="grid grid-cols-2 gap-4">
        <Field label={t('starts_at')} name="startsAt" type="datetime-local" />
        <Field label={t('ends_at')} name="endsAt" type="datetime-local" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field label={t('total_limit')} name="usageLimitTotal" type="number" hint={t('hint_optional')} />
        <Field
          label={t('per_customer_limit')}
          name="usageLimitPerCustomer"
          type="number"
          hint={t('hint_optional')}
        />
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="flex justify-end gap-2 pt-2 max-sm:[&>*]:flex-1">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('creating') : t('create_promo_button')}
        </Button>
      </div>
    </form>
  );
}
