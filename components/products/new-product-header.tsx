'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewProductHeader() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('new_product_title')}</h1>
      <p className="text-sm text-warm-gray">{t('new_product_subtitle')}</p>
    </div>
  );
}
