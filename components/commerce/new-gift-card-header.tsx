'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export function NewGiftCardHeader() {
  const { t } = useTranslation();
  return <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('new_gift_card_title')}</h1>;
}
