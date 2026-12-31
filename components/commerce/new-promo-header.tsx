'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewPromoHeader() {
  const { t } = useTranslation();
  return <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('new_promo_title')}</h1>;
}
