'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateEmployeeAction } from '@/lib/actions/employees';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/products/form-fields';
import { stripPhone } from '@/lib/phone';

export function EmployeeBasicInfoForm({
  employeeId,
  fullName,
  phone,
  commissionPercent,
  monthlySalary,
}: {
  employeeId: string;
  fullName: string;
  phone: string | null;
  commissionPercent: number;
  monthlySalary: number;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSuccess(false);
    setIsSubmitting(true);
    try {
      await updateEmployeeAction({
        employeeId,
        fullName: formData.get('fullName') as string,
        phone: stripPhone(formData.get('phone')) || undefined,
        commissionPercent: Number(formData.get('commissionPercent')),
        monthlySalary: Number(formData.get('monthlySalary')),
      });
      setSuccess(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field label={t('full_name_label')} name="fullName" defaultValue={fullName} required />
        <Field label={t('phone')} name="phone" phone defaultValue={phone ?? undefined} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field
          label={t('commission_percent_label')}
          name="commissionPercent"
          type="number"
          defaultValue={commissionPercent}
        />
        <Field label={t('monthly_salary_label')} name="monthlySalary" type="number" defaultValue={monthlySalary} />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {success && <p className="text-sm text-sage">{t('saved')}</p>}
      <div className="flex justify-end">
        <Button size="sm" disabled={isSubmitting}>
          {isSubmitting ? t('saving') : t('save')}
        </Button>
      </div>
    </form>
  );
}
