'use client';

import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/lib/i18n/language-context';

export function NoTillCard() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardContent className="py-10 text-center">
        <p className="font-medium text-ink">{t('pos_no_till_title')}</p>
        <p className="mt-1 text-sm text-warm-gray">{t('pos_no_till_desc')}</p>
      </CardContent>
    </Card>
  );
}
