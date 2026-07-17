'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Button } from './button';
import { useTranslation } from '@/lib/i18n/language-context';

export function Pagination({
  page,
  totalPages,
  total,
}: {
  page: number;
  totalPages: number;
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useTranslation();

  function goToPage(p: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(p));
    router.push(`${pathname}?${params.toString()}`);
  }

  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between border-t border-ink/10 px-4 py-3 text-sm">
      <p className="text-warm-gray">
        {t('total_records')} <span className="font-data">{total}</span> {t('records_word')} — {t('page_word')}{' '}
        <span className="font-data">{page}</span> / <span className="font-data">{totalPages}</span>
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={page <= 1}
          onClick={() => goToPage(page - 1)}
        >
          ← {t('previous')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={page >= totalPages}
          onClick={() => goToPage(page + 1)}
        >
          {t('next')} →
        </Button>
      </div>
    </div>
  );
}
