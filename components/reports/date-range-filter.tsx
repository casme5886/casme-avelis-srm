'use client';

import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n/language-context';

export function DateRangeFilter({
  fromDate,
  toDate,
  extraFields,
}: {
  fromDate?: string;
  toDate?: string;
  extraFields?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  return (
    <form className="flex flex-wrap items-end gap-3 print:hidden">
      <div>
        <label className="mb-1 block text-xs text-warm-gray">{t('date_start')}</label>
        <input
          type="date"
          name="from"
          defaultValue={fromDate ?? monthStart}
          className="rounded border border-ink/10 bg-white px-3 py-2 text-sm font-data outline-none focus:border-rose"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-warm-gray">{t('date_end')}</label>
        <input
          type="date"
          name="to"
          defaultValue={toDate ?? today}
          className="rounded border border-ink/10 bg-white px-3 py-2 text-sm font-data outline-none focus:border-rose"
        />
      </div>
      {extraFields}
      <Button type="submit" size="sm" variant="secondary">
        {t('filter_button')}
      </Button>
    </form>
  );
}
