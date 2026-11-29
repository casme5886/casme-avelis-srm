'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from './button';

/**
 * Server Component'larda xato ushlanganda ko'rsatiladigan standart
 * holat — "nima noto'g'ri ketdi" va "qanday tuzatish mumkin"ni aniq
 * aytadi (interfeys ovozida, kechirim so'ramasdan).
 */
export function ErrorState({
  message,
  retryHref,
}: {
  message: string;
  retryHref?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded border border-red-200 bg-red-50 px-4 py-8 text-center">
      <p className="font-medium text-red-800">{t('load_failed')}</p>
      <p className="max-w-sm text-sm text-red-700">{message}</p>
      {retryHref && (
        <a href={retryHref}>
          <Button size="sm" variant="secondary">
            {t('retry')}
          </Button>
        </a>
      )}
    </div>
  );
}
