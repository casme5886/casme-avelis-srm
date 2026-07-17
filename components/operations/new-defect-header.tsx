'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewDefectHeader() {
  const { t } = useTranslation();
  return <h1 className="font-display text-2xl font-medium">{t('new_defect_title')}</h1>;
}
