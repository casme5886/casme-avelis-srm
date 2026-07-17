'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function ReceiveStockHeader() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="font-display text-2xl font-medium text-ink">{t('receive_stock_title')}</h1>
      <p className="text-sm text-warm-gray">{t('receive_stock_subtitle')}</p>
    </div>
  );
}
