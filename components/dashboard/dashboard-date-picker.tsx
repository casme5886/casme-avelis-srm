'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatDate } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export type DateRangeKey = { from: string; to: string };

/** "YYYY-MM-DD" — LOKAL sana bo'yicha (UTC parsing bilan bog'liq
 * "bir kun oldinga/orqaga siljish" xatosining oldini olish uchun). */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** "YYYY-MM-DD" -> Date (LOKAL vaqt konstruktori bilan — `new
 * Date("YYYY-MM-DD")` UTC sifatida talqin qilinadi va manfiy vaqt
 * mintaqalarida bir kun orqaga siljib ketishi mumkin). */
export function parseDateKey(key: string): Date {
  const [y, m, day] = key.split('-').map(Number);
  return new Date(y, m - 1, day);
}

/**
 * ✅ YANGI: Bosh sahifadagi sana pilli bosilganda ochiladigan zamonaviy
 * kalendar — foydalanuvchi bitta kunni YOKI "shu sanadan — shu sanagacha"
 * oraliqni tanlab, o'sha davrning savdo tarixini ko'ra oladi. Kelajakdagi
 * kunlar tanlab bo'lmaydi (ular uchun hali savdo ma'lumoti yo'q).
 *
 * Ishlash tartibi: 1-bosish — boshlanish (bir kunlik oraliq sifatida
 * darhol ko'rsatiladi); 2-bosish (boshqa kunga) — tugash sanasi bo'ladi
 * (kichigi avval, kattasi keyin bo'lib avtomatik tartiblanadi); yana
 * bosish — yangi tanlovni boshlaydi. "Qo'llash" tugmasi bilan tasdiqlanadi.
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
  const locale = LOCALE_MAP[language];

  const [viewMonth, setViewMonth] = useState(() => parseDateKey(selectedRange.from));
  const [draftFrom, setDraftFrom] = useState(selectedRange.from);
  const [draftTo, setDraftTo] = useState<string | null>(selectedRange.to);

  // ✅ Modal har safar ochilganda, oxirgi qo'llangan oraliqdan qayta
  // boshlaydi (oldingi ochilishdagi tugallanmagan tanlov qolib ketmasin).
  useEffect(() => {
    if (isOpen) {
      setViewMonth(parseDateKey(selectedRange.from));
      setDraftFrom(selectedRange.from);
      setDraftTo(selectedRange.to);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const today = new Date();
  const todayKey = toDateKey(today);

  function handleDayClick(key: string) {
    if (draftTo === null) {
      // Boshlanish allaqachon tanlangan, endi tugash sanasi tanlanmoqda.
      if (key < draftFrom) {
        setDraftTo(draftFrom);
        setDraftFrom(key);
      } else {
        setDraftTo(key);
      }
    } else {
      // Tugallangan oraliq bor edi — yangi tanlovni boshlaymiz.
      setDraftFrom(key);
      setDraftTo(null);
    }
  }

  function handleApply() {
    onSelect({ from: draftFrom, to: draftTo ?? draftFrom });
  }

  function handleToday() {
    onSelect({ from: todayKey, to: todayKey });
  }

  // Tezkor tanlovlar: Kecha / Bugun / Shu hafta / Shu oy.
  function applyPreset(from: Date, to: Date) {
    setDraftFrom(toDateKey(from));
    setDraftTo(toDateKey(to));
    setViewMonth(new Date(to.getFullYear(), to.getMonth(), 1));
  }
  const presets: { label: string; run: () => void }[] = [
    {
      label: t('transactions_yesterday'),
      run: () => {
        const y = new Date(today);
        y.setDate(today.getDate() - 1);
        applyPreset(y, y);
      },
    },
    { label: t('transactions_today'), run: () => applyPreset(today, today) },
    {
      label: t('date_this_week'),
      run: () => {
        const m = new Date(today);
        m.setDate(today.getDate() - ((today.getDay() + 6) % 7));
        applyPreset(m, today);
      },
    },
    {
      label: t('date_this_month'),
      run: () => applyPreset(new Date(today.getFullYear(), today.getMonth(), 1), today),
    },
  ];

  const weeks = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    // Dushanbadan boshlanadigan setka (getDay(): 0=Yak, 1=Du, ... 6=Sha)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(year, month, day));
    while (cells.length % 7 !== 0) cells.push(null);

    const rows: (Date | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
  }, [viewMonth]);

  const weekdayLabels = useMemo(() => {
    const monday = new Date(2024, 0, 1); // 2024-01-01 — Dushanba
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d.toLocaleDateString(locale, { weekday: 'short' });
    });
  }, [locale]);

  const monthLabel = viewMonth.toLocaleDateString(locale, { month: 'long', year: 'numeric' });

  const rangeStart = draftTo === null ? draftFrom : draftFrom < draftTo ? draftFrom : draftTo;
  const rangeEnd = draftTo === null ? draftFrom : draftFrom < draftTo ? draftTo : draftFrom;

  const helperText =
    draftTo === null
      ? t('pick_end_date')
      : rangeStart === rangeEnd
        ? formatDate(parseDateKey(rangeStart))
        : `${formatDate(parseDateKey(rangeStart))} — ${formatDate(parseDateKey(rangeEnd))}`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm">
      <div className="space-y-4">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={p.run}
              className="shrink-0 rounded-full border border-ink/10 bg-ink/[0.03] px-4 py-2 text-sm font-medium text-rose transition-colors hover:bg-rose-soft/60"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
            aria-label={t('prev_month')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-ink/5"
          >
            <ChevronLeft size={18} />
          </button>
          <p className="text-sm font-semibold capitalize text-ink">{monthLabel}</p>
          <button
            type="button"
            onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
            aria-label={t('next_month')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-ink/5"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium uppercase text-warm-gray">
          {weekdayLabels.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {weeks.flat().map((day, i) => {
            if (!day) return <div key={i} />;
            const key = toDateKey(day);
            const isFuture = key > todayKey;
            const isToday = key === todayKey;
            const isRangeStart = key === rangeStart;
            const isRangeEnd = key === rangeEnd;
            const isInRange = key > rangeStart && key < rangeEnd;
            const isEdge = isRangeStart || isRangeEnd;

            return (
              <div
                key={i}
                className={`flex items-center justify-center py-0.5 ${
                  isInRange || isEdge
                    ? isRangeStart && !isRangeEnd
                      ? 'rounded-l-full bg-rose-soft'
                      : isRangeEnd && !isRangeStart
                        ? 'rounded-r-full bg-rose-soft'
                        : isInRange
                          ? 'bg-rose-soft'
                          : ''
                    : ''
                }`}
              >
                <button
                  type="button"
                  disabled={isFuture}
                  onClick={() => handleDayClick(key)}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-data text-sm transition-colors ${
                    isEdge
                      ? 'bg-rose font-semibold text-white'
                      : isFuture
                        ? 'text-ink/20'
                        : isToday
                          ? 'border border-rose text-rose'
                          : 'text-ink hover:bg-rose-soft/60'
                  }`}
                >
                  {day.getDate()}
                </button>
              </div>
            );
          })}
        </div>

        <p className="text-center text-sm font-medium text-ink">{helperText}</p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleToday}
            className="flex-1 rounded-lg border border-ink/10 py-2.5 text-sm font-medium text-rose transition-colors hover:bg-rose-soft/40"
          >
            {t('transactions_today')}
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 rounded-lg bg-rose py-2.5 text-sm font-medium text-white transition-colors hover:bg-rose/90"
          >
            {t('apply_button')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
