'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { createSupplierAction, updateSupplierAction } from '@/lib/actions/suppliers';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/products/form-fields';
import { stripPhone } from '@/lib/phone';

const formSchema = z.object({
  name: z.string().min(2, 'v_title_min2'),
  phone: z.string().optional(),
  address: z.string().optional(),
});

type Supplier = { id: string; name: string; phone: string | null; address: string | null };

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const router = useRouter();
  const { t } = useTranslation();
  const isEdit = !!supplier;

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setErrors({});

    const raw = {
      name: formData.get('name') as string,
      phone: stripPhone(formData.get('phone')) || undefined,
      address: (formData.get('address') as string) || undefined,
    };

    const parsed = formSchema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => (fieldErrors[e.path[0] as string] = t(e.message as TranslationKey)));
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEdit) {
        await updateSupplierAction({ supplierId: supplier.id, ...parsed.data });
        router.refresh();
      } else {
        const created = await createSupplierAction(parsed.data);
        router.push(`/suppliers/${created.id}`);
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <Field label={t('name')} name="name" defaultValue={supplier?.name} error={errors.name} required />
      <Field label={t('phone')} name="phone" phone defaultValue={supplier?.phone ?? undefined} />
      <Field label={t('address')} name="address" defaultValue={supplier?.address ?? undefined} />

      {submitError && <p className="text-sm text-red-700">{submitError}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('saving') : isEdit ? t('save') : t('create_button')}
        </Button>
      </div>
    </form>
  );
}
