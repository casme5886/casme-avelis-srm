'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewReturnHeader() {
  const { t } = useTranslation();
  return <h1 className="font-display text-2xl font-medium">{t('new_return_title')}</h1>;
}
