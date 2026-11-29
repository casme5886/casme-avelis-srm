'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';

/** Server komponentlar ichida tarjima matni (til brauzerda tanlanadi). */
export function T({ k }: { k: TranslationKey }) {
  const { t } = useTranslation();
  return <>{t(k)}</>;
}
