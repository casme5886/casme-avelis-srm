'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { createCustomerAction, updateCustomerAction } from '@/lib/actions/customers';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Field, SelectField, type Option } from '@/components/products/form-fields';
import { stripPhone } from '@/lib/phone';

const phoneRegex = /^\+?[0-9]{9,15}$/;

const formSchema = z.object({
  fullName: z.string().min(2, 'v_name_min2'),
  phone: z.string().regex(phoneRegex, 'v_phone_fmt'),
  address: z.string().optional(),
  tierId: z.string().optional(),
});

type Customer = {
  id: string;
  full_name: string;
  phone: string;
  address: string | null;
  tier_id: string | null;
};

export function CustomerForm({
  customer,
  tiers,
}: {
  customer?: Customer;
  tiers: Option[];
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const isEdit = !!customer;

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setWarning(null);
    setErrors({});

    const raw = {
      fullName: formData.get('fullName') as string,
      phone: stripPhone(formData.get('phone')),
      address: (formData.get('address') as string) || undefined,
      tierId: (formData.get('tierId') as string) || undefined,
    };

    const parsed = formSchema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => {
        fieldErrors[e.path[0] as string] = t(e.message as TranslationKey);
      });
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEdit) {
        await updateCustomerAction({
          customerId: customer.id,
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          address: parsed.data.address,
          tierId: parsed.data.tierId ?? null,
        });
        router.refresh();
      } else {
        const result = await createCustomerAction({
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          address: parsed.data.address,
        });
        if (result.warning) {
          setWarning(result.warning);
          setIsSubmitting(false);
          return;
        }
        router.push(`/customers/${result.customer!.id}`);
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <Field
        label={t('customer_name_label')}
        name="fullName"
        defaultValue={customer?.full_name}
        error={errors.fullName}
        required
      />
      <Field
        label={t('phone')}
        name="phone"
        phone
        defaultValue={customer?.phone}
        error={errors.phone}
        hint={t('phone_hint')}
        required
      />
      <Field label={t('address')} name="address" defaultValue={customer?.address ?? undefined} />

      {isEdit && (
        <SelectField
          label={t('loyalty_tier')}
          name="tierId"
          options={tiers}
          defaultValue={customer?.tier_id ?? undefined}
        />
      )}

      {warning && (
        <p className="rounded bg-amber-soft px-3 py-2 text-sm text-amber">{warning}</p>
      )}
      {submitError && <p className="text-sm text-red-700">{submitError}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('saving') : isEdit ? t('save') : t('create_customer_button')}
        </Button>
      </div>
    </form>
  );
}
