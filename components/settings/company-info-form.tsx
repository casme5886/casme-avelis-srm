'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateCompanySettingsAction } from '@/lib/actions/admin';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/products/form-fields';

type Settings = {
  company_name: string | null;
  tax_percent: number;
  default_currency: string | null;
  receipt_footer_text: string | null;
  company_address: string | null;
  company_phone: string | null;
  tax_id: string | null;
  legal_entity_info: string | null;
  receipt_qr_content: string | null;
};

export function CompanyInfoForm({ settings }: { settings: Settings }) {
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
      await updateCompanySettingsAction({
        companyName: formData.get('companyName') as string,
        taxPercent: Number(formData.get('taxPercent')),
        defaultCurrency: formData.get('defaultCurrency') as string,
        companyAddress: (formData.get('companyAddress') as string) || undefined,
        companyPhone: (formData.get('companyPhone') as string) || undefined,
        taxId: (formData.get('taxId') as string) || undefined,
        legalEntityInfo: (formData.get('legalEntityInfo') as string) || undefined,
        receiptQrContent: (formData.get('receiptQrContent') as string) || undefined,
        receiptFooterText: (formData.get('receiptFooterText') as string) || undefined,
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
      <Field
        label={t('company_name')}
        name="companyName"
        defaultValue={settings.company_name ?? undefined}
      />

      <div className="grid grid-cols-2 gap-4">
        <Field
          label={t('tax_percent')}
          name="taxPercent"
          type="number"
          defaultValue={settings.tax_percent}
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">{t('default_currency')}</label>
          <select
            name="defaultCurrency"
            defaultValue={settings.default_currency ?? 'UZS'}
            className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
          >
            <option value="UZS">UZS — O'zbek so'mi</option>
            <option value="USD">USD — AQSh dollari</option>
          </select>
        </div>
      </div>

      <Field
        label={t('legal_entity_label')}
        name="legalEntityInfo"
        defaultValue={settings.legal_entity_info ?? undefined}
        hint={t('legal_entity_hint')}
      />

      <div className="grid grid-cols-2 gap-4">
        <Field label={t('address')} name="companyAddress" defaultValue={settings.company_address ?? undefined} />
        <Field label={t('phone')} name="companyPhone" defaultValue={settings.company_phone ?? undefined} />
      </div>

      <Field label={t('tax_id_label')} name="taxId" defaultValue={settings.tax_id ?? undefined} hint={t('tax_id_hint')} />

      <Field
        label={t('qr_content_label')}
        name="receiptQrContent"
        defaultValue={settings.receipt_qr_content ?? undefined}
        hint={t('qr_content_hint')}
      />

      <div>
        <label className="mb-1 block text-sm font-medium text-ink">{t('receipt_footer')}</label>
        <textarea
          name="receiptFooterText"
          defaultValue={settings.receipt_footer_text ?? undefined}
          rows={3}
          placeholder={t('receipt_footer_placeholder')}
          className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
        />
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
