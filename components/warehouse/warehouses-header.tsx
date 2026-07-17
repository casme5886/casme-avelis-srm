'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function WarehousesHeader() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="font-display text-2xl font-medium text-ink">{t('warehouses_title')}</h1>
    </div>
  );
}
