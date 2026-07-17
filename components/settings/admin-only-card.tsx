'use client';

import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/lib/i18n/language-context';

export function AdminOnlyCard() {
  const { t } = useTranslation();
  return (
    <Card>
      <CardContent className="py-10 text-center text-warm-gray">{t('admin_only_settings')}</CardContent>
    </Card>
  );
}
