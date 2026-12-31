'use client';

import { useState } from 'react';
import { Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DashboardDatePickerModal,
  parseDateKey,
  toDateKey,
  type DateRangeKey,
} from '@/components/dashboard/dashboard-date-picker';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatDate } from '@/lib/utils/format';

/**
 * ✅ YANGILANDI: sana oralig'ini tanlash endi ikkita alohida "eski"
 * `<input type="date">` o'rniga, Bosh sahifadagi bilan bir xil zamonaviy
 * kalendar (`DashboardDatePickerModal`) orqali amalga oshiriladi — bitta
 * tugma bosilganda kalendar ochilib, "shu sanadan — shu sanagacha"
 * oraliq tanlanadi. Tanlangan qiymatlar yashirin (`hidden`) inputlar
 * orqali forma bilan birga (GET so'rov, `searchParams`) yuboriladi —
 * shu sahifaning serverdagi qismi o'zgarishsiz qoladi.
 */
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
  const today = toDateKey(new Date());
  const monthStart = toDateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  const [range, setRange] = useState<DateRangeKey>({
    from: fromDate ?? monthStart,
    to: toDate ?? today,
  });
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const rangeLabel =
    range.from === range.to
      ? formatDate(parseDateKey(range.from))
      : `${formatDate(parseDateKey(range.from))} — ${formatDate(parseDateKey(range.to))}`;

  return (
    <form className="flex flex-wrap items-end gap-3 rounded-[22px] bg-surface p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] print:hidden">
      <input type="hidden" name="from" value={range.from} />
      <input type="hidden" name="to" value={range.to} />

      <div>
        <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('date_range_label')}</label>
        <button
          type="button"
          onClick={() => setIsPickerOpen(true)}
          className="flex h-11 items-center gap-2 rounded-xl bg-ink/[0.06] px-4 text-[15px] font-medium font-data text-ink outline-none transition-colors hover:bg-ink/[0.09] focus:ring-2 focus:ring-rose/40"
        >
          <Calendar size={15} className="text-ink/70" />
          {rangeLabel}
        </button>
      </div>

      {extraFields}

      <Button type="submit" size="md" className="h-11">
        {t('filter_button')}
      </Button>

      <DashboardDatePickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        selectedRange={range}
        onSelect={(next) => {
          setRange(next);
          setIsPickerOpen(false);
        }}
      />
    </form>
  );
}
