'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronDown, Play } from 'lucide-react';
import { formatNumber } from '@/lib/utils/format';
import { useTranslation } from '@/lib/i18n/language-context';

/** Bosh sahifadagi Billz uslubidagi karta: sarlavha, katta qiymat, o'ngda yumaloq belgi, pastda qatorlar. */
export function StatCard({
  title,
  value,
  unit,
  icon,
  iconHref,
  subtitle,
  children,
}: {
  title: string;
  value?: number;
  unit?: string;
  icon: React.ReactNode;
  iconHref?: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const iconEl = (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-rose/[0.1] text-rose">{icon}</span>
  );
  return (
    <section className="overflow-hidden rounded-3xl bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div className="flex items-center justify-between gap-3 px-5 py-5">
        <div className="min-w-0">
          <p className="text-[22px] font-bold tracking-tight text-ink">{title}</p>
          {value !== undefined && (
            <p className="mt-0.5 truncate text-[26px] font-bold tabular-nums text-rose">
              {formatNumber(Math.round(value))}{' '}
              {unit && <span className="text-[20px] font-semibold text-warm-gray">{unit}</span>}
            </p>
          )}
          {subtitle}
        </div>
        {iconHref ? (
          <Link href={iconHref} aria-label={title}>
            {iconEl}
          </Link>
        ) : (
          iconEl
        )}
      </div>
      {children}
    </section>
  );
}

export function StatRow({ label, value, unit, rank }: { label: string; value: number; unit: string; rank?: number }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-ink/[0.06] px-5 py-4 text-[16px]">
      <span className="flex min-w-0 items-center gap-2.5 text-ink/80">
        {rank !== undefined && (
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose/[0.1] text-xs font-semibold text-rose">
            {rank}
          </span>
        )}
        <span className="line-clamp-3">{label}</span>
      </span>
      <span className="shrink-0 font-medium tabular-nums text-rose">
        {formatNumber(Math.round(value))} {unit}
      </span>
    </div>
  );
}

/** "Sotuv summasi ⌄" kabi kichik tanlagich. */
export function MetricPicker<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.id === value);
  return (
    <div className="relative mt-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-[16px] font-medium text-rose"
      >
        {current?.label}
        <ChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute left-0 top-full z-40 mt-2 min-w-[200px] overflow-hidden rounded-2xl bg-surface shadow-lg ring-1 ring-ink/10">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-[15px] text-ink hover:bg-ink/[0.04]"
              >
                {o.label}
                {o.id === value && <span className="text-rose">✓</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** "O'quv videolar" kartasi — videolar keyinroq /learn sahifasiga joylanadi. */
export function LearnCard() {
  const { t } = useTranslation();
  return (
    <Link
      href="/learn"
      className="flex items-center justify-between gap-3 overflow-hidden rounded-3xl bg-surface py-4 pl-5 pr-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
    >
      <div className="min-w-0">
        <p className="whitespace-nowrap text-[20px] font-bold tracking-tight text-ink">{t('learn_title')}</p>
        <p className="mt-1 text-[14px] leading-snug text-ink/70">{t('learn_subtitle')}</p>
      </div>
      {/* Kichik illyustratsiya: ikki telefon va ijro tugmasi */}
      <div className="relative h-[88px] w-[124px] shrink-0 rounded-2xl bg-rose/[0.1]">
        <div className="absolute bottom-0 left-3 h-[74px] w-[44px] rounded-t-[10px] border-[3px] border-b-0 border-ink/80 bg-surface p-1">
          <div className="mb-1 h-1.5 w-6 rounded bg-ink/15" />
          <div className="grid grid-cols-3 gap-0.5">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="h-2 rounded-sm bg-ink/10" />
            ))}
          </div>
        </div>
        <div className="absolute bottom-0 right-3 h-[80px] w-[48px] rounded-t-[10px] border-[3px] border-b-0 border-ink/80 bg-surface p-1">
          <div className="mb-1 h-1.5 w-7 rounded bg-ink/15" />
          <div className="space-y-1">
            <div className="h-2 rounded-sm bg-rose/30" />
            <div className="h-2 rounded-sm bg-ink/10" />
            <div className="h-2 w-2/3 rounded-sm bg-ink/10" />
          </div>
        </div>
        <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-rose text-white shadow-md">
          <Play size={18} fill="currentColor" className="ml-0.5" />
        </span>
      </div>
    </Link>
  );
}
