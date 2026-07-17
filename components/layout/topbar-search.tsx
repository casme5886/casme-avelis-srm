'use client';

import { Search } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';

export function TopbarSearch() {
  const { t } = useTranslation();

  return (
    <div className="relative hidden w-full max-w-md sm:block">
      <Search
        size={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray"
      />
      <input
        type="search"
        placeholder={t('search_placeholder')}
        className="w-full rounded-lg border border-ink/10 bg-porcelain py-2 pl-9 pr-3 text-sm outline-none placeholder:text-warm-gray transition-colors focus:border-rose"
      />
    </div>
  );
}
