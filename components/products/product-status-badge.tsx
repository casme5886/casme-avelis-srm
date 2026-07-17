'use client';

import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/lib/i18n/language-context';

export function ProductStatusBadge({ isActive }: { isActive: boolean }) {
  const { t } = useTranslation();
  return <Badge tone={isActive ? 'positive' : 'neutral'}>{isActive ? t('active') : t('inactive')}</Badge>;
}
