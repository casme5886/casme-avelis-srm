'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewCustomerHeader() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="font-display text-2xl font-medium">{t('new_customer')}</h1>
    </div>
  );
}
