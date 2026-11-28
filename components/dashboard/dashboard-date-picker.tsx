'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { useSwipeToClose } from '@/lib/hooks/use-swipe-to-close';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatDate } from '@/lib/utils/format';
import { MONTHS, WEEKDAYS_SHORT } from '@/lib/utils/calendar-names';

export type DateRangeKey = { from: string; to: string };

/** "YYYY-MM-DD" — LOKAL sana bo'yicha (UTC parsing bilan bog'liq
 * "bir kun oldinga/orqaga siljish" xatosining oldini olish uchun). */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** "YYYY-MM-DD" -> Date (LOKAL vaqt konstruktori bilan). */
export function parseDateKey(key: string): Date {
  const [y, m, day] = key.split('-').map(Number);
  return new Date(y, m - 1, day);
}

/** Kalendarda ko'rsatiladigan oylar soni (joriy oydan orqaga). */
const MONTHS_BACK = 24;

function monthCells(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // dushanbadan boshlanadi
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  return cells;
}

/**
 * Zamonaviy (iOS/Billz uslubidagi) sana tanlash varag'i:
 * - tepada tezkor tanlovlar: Kecha / Bugun / Shu hafta / Shu oy / Shu yil;
 * - oylar ketma-ket, yuqoriga surib o'tgan oylarga qaytiladi;
 * - 1-bosish — boshlanish, 2-bosish — tugash sanasi (oraliq); "Qo'llash" bilan tasdiqlanadi.
 * Kelajakdagi kunlarni tanlab bo'lmaydi.
 */
export function DashboardDatePickerModal({
  isOpen,
  onClose,
  selectedRange,
  onSelect,
}: {
  isOpen: boolean;
  onClose: () => void;
  selectedRange: DateRangeKey;
  onSelect: (range: DateRangeKey) => void;
}) {
  const { t, language } = useTranslation();
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [draftFrom, setDraftFrom] = useState(selectedRange.from);
  const [draftTo, setDraftTo] = useState<string | null>(selectedRange.to);

  useFocusTrap(panelRef, isOpen, onClose);
  const swipe = useSwipeToClose(panelRef, onClose, scrollRef);

  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const months = useMemo(() => {
    const list: { year: number; month: number }[] = [];
    for (let i = MONTHS_BACK - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      list.push({ year: d.getFullYear(), month: d.getMonth() });
    }
    return list;
  }, [today]);

  function scrollToMonth(key: string, smooth = false) {
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-month="${key.slice(0, 7)}"]`);
    const box = scrollRef.current;
    if (el && box) box.scrollTo({ top: el.offsetTop - 8, behavior: smooth ? 'smooth' : 'auto' });
  }

  // Har ochilganda oxirgi qo'llangan oraliqdan boshlaydi va o'sha oyga suriladi.
  useEffect(() => {
    if (!isOpen) return;
    setDraftFrom(selectedRange.from);
    setDraftTo(selectedRange.to);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => scrollToMonth(selectedRange.from));
    return () => {
      document.body.style.overflow = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  function handleDayClick(key: string) {
    if (draftTo === null) {
      if (key < draftFrom) {
        setDraftTo(draftFrom);
        setDraftFrom(key);
      } else {
        setDraftTo(key);
      }
    } else {
      setDraftFrom(key);
      setDraftTo(null);
    }
  }

  function preset(from: Date, to: Date) {
    const f = toDateKey(from);
    setDraftFrom(f);
    setDraftTo(toDateKey(to));
    scrollToMonth(f, true);
  }

  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const presets = [
    { label: t('transactions_yesterday'), run: () => preset(yesterday, yesterday) },
    { label: t('transactions_today'), run: () => preset(today, today) },
    { label: t('date_this_week'), run: () => preset(startOfWeek, today) },
    { label: t('date_this_month'), run: () => preset(new Date(today.getFullYear(), today.getMonth(), 1), today) },
    { label: t('date_this_year'), run: () => preset(new Date(today.getFullYear(), 0, 1), today) },
  ];

  const rangeStart = draftTo === null ? draftFrom : draftFrom < draftTo ? draftFrom : draftTo;
  const rangeEnd = draftTo === null ? draftFrom : draftFrom < draftTo ? draftTo : draftFrom;

  const summary =
    draftTo === null
      ? `${formatDate(parseDateKey(draftFrom))} — …`
      : rangeStart === rangeEnd
        ? formatDate(parseDateKey(rangeStart))
        : `${formatDate(parseDateKey(rangeStart))} — ${formatDate(parseDateKey(rangeEnd))}`;

  const weekdays = WEEKDAYS_SHORT[language] ?? WEEKDAYS_SHORT.uz;
  const monthNames = MONTHS[language] ?? MONTHS.uz;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={onClose} aria-hidden="true" />

      <div
        ref={panelRef}
        {...swipe}
        role="dialog"
        aria-modal="true"
        aria-label={t('tx_pick_date')}
        className="relative flex h-[88vh] w-full flex-col overflow-hidden rounded-t-[22px] bg-surface shadow-xl animate-slide-up sm:h-[80vh] sm:max-w-md sm:rounded-[22px] sm:animate-scale-in"
      >
        {/* Sarlavha */}
        <div className="relative flex shrink-0 items-center justify-center border-b border-ink/[0.07] px-4 pb-3 pt-2">
          <div className="absolute left-1/2 top-1.5 h-[5px] w-9 -translate-x-1/2 rounded-full bg-ink/20 sm:hidden" />
          <button
            type="button"
            onClick={onClose}
            className="absolute left-1 top-1/2 mt-1 -translate-y-1/2 rounded-lg px-3 py-2.5 text-[16px] text-rose"
          >
            {t('tx_cancel')}
          </button>
          <p className="mt-3 text-[17px] font-semibold text-ink">{t('tx_pick_date')}</p>
        </div>

        {/* Tezkor tanlovlar */}
        <div data-no-swipe className="flex shrink-0 gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={p.run}
              className="shrink-0 rounded-full bg-ink/[0.06] px-4 py-2 text-[15px] font-medium text-rose"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Oylar — yuqoriga surib o'tgan oylarga qaytiladi */}
        <div ref={scrollRef} className="relative flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          {months.map(({ year, month }) => {
            const mKey = `${year}-${String(month + 1).padStart(2, '0')}`;
            const cells = monthCells(year, month);
            return (
              <section key={mKey} data-month={mKey} className="pt-4">
                <p className="pb-3 text-center text-[17px] font-semibold text-ink">
                  {monthNames[month]} {year}
                </p>
                <div className="grid grid-cols-7 pb-1 text-center text-[13px] font-medium text-warm-gray">
                  {weekdays.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {cells.map((day, i) => {
                    if (!day) return <div key={i} />;
                    const key = toDateKey(day);
                    const isFuture = key > todayKey;
                    const isStart = key === rangeStart;
                    const isEnd = key === rangeEnd;
                    const isEdge = isStart || isEnd;
                    const inRange = key > rangeStart && key < rangeEnd;
                    const col = i % 7;
                    return (
                      <div
                        key={i}
                        className={`flex items-center justify-center py-1 ${
                          inRange
                            ? `bg-rose/[0.12] ${col === 0 ? 'rounded-l-full' : ''} ${col === 6 ? 'rounded-r-full' : ''}`
                            : isStart && !isEnd
                              ? 'rounded-l-full bg-rose/[0.12]'
                              : isEnd && !isStart
                                ? 'rounded-r-full bg-rose/[0.12]'
                                : ''
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isFuture}
                          onClick={() => handleDayClick(key)}
                          className={`flex h-11 w-11 items-center justify-center rounded-full text-[17px] tabular-nums transition-colors ${
                            isEdge
                              ? 'bg-rose font-semibold text-white'
                              : isFuture
                                ? 'text-ink/25'
                                : key === todayKey
                                  ? 'font-semibold text-rose'
                                  : 'text-ink'
                          }`}
                        >
                          {day.getDate()}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Pastki qism */}
        <div
          className="shrink-0 border-t border-ink/[0.07] bg-surface px-4 pt-3"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <p className="pb-2 text-center text-[15px] font-medium tabular-nums text-ink/80">{summary}</p>
          <button
            type="button"
            onClick={() => onSelect({ from: draftFrom, to: draftTo ?? draftFrom })}
            className="h-[52px] w-full rounded-full bg-rose text-[17px] font-semibold text-white active:opacity-70"
          >
            {t('apply_button')}
          </button>
        </div>
      </div>
    </div>
  );
}
