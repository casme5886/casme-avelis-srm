'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewDefectHeader() {
  const { t } = useTranslation();
  return <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('new_defect_title')}</h1>;
}
