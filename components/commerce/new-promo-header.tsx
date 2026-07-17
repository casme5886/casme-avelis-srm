'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewPromoHeader() {
  const { t } = useTranslation();
  return <h1 className="font-display text-2xl font-medium">{t('new_promo_title')}</h1>;
}
