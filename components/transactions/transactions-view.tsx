'use client';

import { AccountSheet } from '@/components/account/account-sheet';
import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, Check, ChevronDown, ChevronLeft, ChevronRight, Filter, Search, User, CalendarDays } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate } from '@/lib/utils/format';
import { DashboardDatePickerModal, parseDateKey, type DateRangeKey } from '@/components/dashboard/dashboard-date-picker';
import type { TransactionFilters, TransactionRow } from '@/lib/actions/transactions';
import { matchesQuery } from '@/lib/search';

type Options = {
  warehouses: { id: string; name: string }[];
  paymentMethods: { code: string; display_name: string }[];
  sellers: { id: string; full_name: string }[];
};

const CHANNEL_DOT: Record<string, string> = {
  offline: 'bg-sky-400',
  api: 'bg-sky-400',
};

function localDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function timeOf(iso: string): string {
  const d = new Date(iso);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

export function TransactionsView({
  rows,
  truncated,
  filters,
  options,
  account,
}: {
  rows: TransactionRow[];
  truncated: boolean;
  filters: TransactionFilters;
  options: Options;
  account?: { fullName: string; storeName: string | null } | null;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [isDateOpen, setIsDateOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Sotuvga kirib qaytganda — o'sha sana/filtr va ro'yxatdagi o'sha joyga qaytamiz
  useEffect(() => {
    const KEY = 'merko:tx:state';
    let saved: { qs?: string; y?: number; at?: number } = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    } catch {
      /* ignore */
    }
    const qs = window.location.search.replace(/^\?/, '');
    if (!saved.at || Date.now() - saved.at > 30 * 60 * 1000) saved = {};
    if (!qs && saved.qs) {
      router.replace(`/transactions?${saved.qs}`);
      return;
    }
    if (saved.y && saved.qs === qs) {
      const y = saved.y;
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    }
    let tm: number | undefined;
    const save = () => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ qs: window.location.search.replace(/^\?/, ''), y: window.scrollY, at: Date.now() }));
      } catch {
        /* ignore */
      }
    };
    const onScroll = () => {
      window.clearTimeout(tm);
      tm = window.setTimeout(save, 120);
    };
    save();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(tm);
      window.removeEventListener('scroll', onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.from, filters.to, filters.warehouseId, filters.paymentType, filters.cashierId, filters.amountMin, filters.amountMax, filters.online]);

  function navigate(next: Partial<TransactionFilters>) {
    const f = { ...filters, ...next };
    const p = new URLSearchParams();
    p.set('from', f.from);
    p.set('to', f.to);
    if (f.warehouseId) p.set('wh', f.warehouseId);
    if (f.paymentType) p.set('pay', f.paymentType);
    if (f.cashierId) p.set('seller', f.cashierId);
    if (f.amountMin !== undefined) p.set('min', String(f.amountMin));
    if (f.amountMax !== undefined) p.set('max', String(f.amountMax));
    if (f.online) p.set('online', '1');
    startTransition(() => router.push(`/transactions?${p.toString()}`));
  }

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((r) => matchesQuery(term, r.order_number, r.customer, r.customer_phone, r.cashier));
  }, [rows, search]);

  const groups = useMemo(() => {
    const map = new Map<string, TransactionRow[]>();
    visible.forEach((r) => {
      const k = localDayKey(r.created_at);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(r);
    });
    return Array.from(map.entries());
  }, [visible]);

  const activeFilterCount =
    (filters.warehouseId ? 1 : 0) +
    (filters.paymentType ? 1 : 0) +
    (filters.cashierId ? 1 : 0) +
    (filters.online ? 1 : 0) +
    (filters.amountMin !== undefined || filters.amountMax !== undefined ? 1 : 0);

  const rangeLabel =
    filters.from === filters.to
      ? formatDate(parseDateKey(filters.from))
      : `${formatDate(parseDateKey(filters.from))} — ${formatDate(parseDateKey(filters.to))}`;

  const statsHref = `/transactions/stats?from=${filters.from}&to=${filters.to}`;

  return (
    <div className={`-mx-4 -mt-4 animate-fade-in sm:mx-0 sm:mt-0 ${isPending ? 'opacity-60' : ''}`}>
      {/* Sarlavha + qidiruv */}
      <div
        data-own-header
        className="rounded-b-[32px] bg-surface px-4 pb-4 shadow-sm sm:rounded-3xl sm:pt-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="truncate font-sans text-[30px] font-bold tracking-tight text-ink">{t('nav_transactions')}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="flex h-12 min-w-12 items-center justify-center rounded-full bg-ink/[0.05] px-3.5 font-data text-[20px] font-semibold text-rose">
              {visible.length}
            </span>
            <button
              type="button"
              onClick={() => setIsDateOpen(true)}
              className="hidden items-center gap-2 rounded-full bg-rose-soft px-4 py-2.5 text-sm font-medium text-rose md:flex"
            >
              <CalendarDays size={16} />
              {rangeLabel}
            </button>
            <Link
              href={statsHref}
              aria-label={t('tx_stats')}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.05] text-rose transition-colors hover:bg-rose-soft"
            >
              <BarChart3 size={22} />
            </Link>
            {account && (
              <div className="sm:hidden">
                <AccountSheet fullName={account.fullName} storeName={account.storeName} />
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex h-[52px] items-stretch overflow-hidden rounded-2xl bg-ink/[0.05]">
          <div className="flex flex-1 items-center gap-2 px-4">
            <Search size={18} className="shrink-0 text-warm-gray" />
            <input type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('tx_search_ph')}
              className="w-full bg-transparent text-[17px] text-ink outline-none placeholder:text-warm-gray"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            aria-label={t('tx_filters')}
            className="relative flex w-14 items-center justify-center border-l border-ink/10 text-rose"
          >
            <Filter size={20} fill="currentColor" />
            {activeFilterCount > 0 && (
              <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose px-1 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {truncated && <p className="px-4 pt-3 text-xs text-amber">{t('tx_truncated')}</p>}

      {/* Ro'yxat — kunlar bo'yicha */}
      <div className="mt-3 space-y-3 pb-24">
        {groups.length === 0 && (
          <div className="rounded-3xl bg-surface px-4 py-12 text-center text-sm text-warm-gray">
            {t('transactions_empty')}
          </div>
        )}

        {groups.map(([day, list]) => {
          const isCollapsed = collapsed[day];
          return (
            <section key={day} className="overflow-hidden rounded-3xl bg-surface shadow-sm">
              <button
                type="button"
                onClick={() => setCollapsed((c) => ({ ...c, [day]: !c[day] }))}
                className="flex w-full items-center justify-between px-4 py-4"
              >
                <span className="font-data text-lg font-bold text-ink">{formatDate(parseDateKey(day))}</span>
                <ChevronDown
                  size={22}
                  className={`text-warm-gray transition-transform ${isCollapsed ? '' : 'rotate-180'}`}
                />
              </button>

              {!isCollapsed &&
                list.map((r) => (
                  <Link
                    key={r.id}
                    href={`/orders/${r.id}`}
                    className="block border-t border-ink/[0.06] px-4 py-3.5 transition-colors hover:bg-rose-soft/30 active:bg-rose-soft/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="truncate text-[15px] font-medium text-rose">
                        {t('tx_sale')} #{r.order_number ?? r.id.slice(0, 8)}
                      </span>
                      <span className="shrink-0 font-data text-[15px] font-semibold text-rose">
                        {formatNumber(Math.round(r.total_amount))} UZS
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="font-data text-[15px] text-ink/80">{timeOf(r.created_at)}</span>
                        <span className="rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-xs font-medium text-ink/70">
                          {formatNumber(r.items)} {t('unit_short')}
                        </span>
                      </div>
                      <span className="flex min-w-0 items-center gap-1.5 text-sm text-ink/80">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${CHANNEL_DOT[r.channel] ?? 'bg-sky-400'}`} />
                        <span className="truncate">{r.warehouse ?? r.channel}</span>
                      </span>
                    </div>
                    {(r.customer || r.customer_phone || r.cashier) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(r.customer || r.customer_phone) && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/[0.06] px-3 py-1 text-sm text-ink/80">
                            <User size={14} className="text-rose" fill="currentColor" />
                            {r.customer ?? r.customer_phone}
                          </span>
                        )}
                        {r.cashier && (
                          <span className="inline-flex items-center rounded-full px-1 py-1 text-xs text-warm-gray">
                            {t('tx_seller')}: {r.cashier}
                          </span>
                        )}
                      </div>
                    )}
                  </Link>
                ))}
            </section>
          );
        })}
      </div>

      {/* Mobil: pastki menyu ustidagi sana tugmasi */}
      <button
        type="button"
        onClick={() => setIsDateOpen(true)}
        className="fixed inset-x-4 z-20 flex items-center justify-center gap-2 rounded-full bg-surface/95 py-3.5 text-[15px] font-semibold text-ink shadow-lg ring-1 ring-ink/10 backdrop-blur active:scale-[0.98] md:hidden"
        style={{ bottom: 'calc(4.75rem + max(env(safe-area-inset-bottom), 30px))' }}
      >
        <CalendarDays size={18} className="text-rose" />
        {rangeLabel}
      </button>

      <DashboardDatePickerModal
        isOpen={isDateOpen}
        onClose={() => setIsDateOpen(false)}
        selectedRange={{ from: filters.from, to: filters.to }}
        onSelect={(r: DateRangeKey) => {
          setIsDateOpen(false);
          navigate({ from: r.from, to: r.to });
        }}
      />

      {isFilterOpen && (
        <FilterSheet
          filters={filters}
          options={options}
          onClose={() => setIsFilterOpen(false)}
          onApply={(f) => {
            setIsFilterOpen(false);
            navigate(f);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Filtrlar oynasi (Billz'dagi kabi to'liq ekran)
// ---------------------------------------------------------------------
function FilterSheet({
  filters,
  options,
  onClose,
  onApply,
}: {
  filters: TransactionFilters;
  options: Options;
  onClose: () => void;
  onApply: (f: Partial<TransactionFilters>) => void;
}) {
  const { t } = useTranslation();
  const split = (v?: string) => (v ?? '').split(',').filter(Boolean);
  const [wh, setWh] = useState<string[]>(split(filters.warehouseId));
  const [pay, setPay] = useState<string[]>(split(filters.paymentType));
  const [seller, setSeller] = useState<string[]>(split(filters.cashierId));
  const [min, setMin] = useState(filters.amountMin !== undefined ? String(filters.amountMin) : '');
  const [max, setMax] = useState(filters.amountMax !== undefined ? String(filters.amountMax) : '');
  const [online, setOnline] = useState(!!filters.online);
  const [picker, setPicker] = useState<null | 'wh' | 'pay' | 'seller'>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [q, setQ] = useState('');

  const dirty = wh.length || pay.length || seller.length || min || max || online;
  const toNum = (v: string) => {
    const n = Number(v.replace(/\s/g, ''));
    return v.trim() && Number.isFinite(n) ? n : undefined;
  };

  const pickerData =
    picker === 'wh'
      ? { title: t('tx_store'), set: setWh, items: options.warehouses.map((w) => ({ id: w.id, label: w.name })) }
      : picker === 'pay'
        ? { title: t('tx_payment_type'), set: setPay, items: options.paymentMethods.map((p) => ({ id: p.code, label: p.display_name })) }
        : picker === 'seller'
          ? { title: t('tx_seller'), set: setSeller, items: options.sellers.map((s) => ({ id: s.id, label: s.full_name })) }
          : null;

  function openPicker(kind: 'wh' | 'pay' | 'seller') {
    setDraft(kind === 'wh' ? wh : kind === 'pay' ? pay : seller);
    setQ('');
    setPicker(kind);
  }

  const labelOf = (kind: 'wh' | 'pay' | 'seller') => {
    const ids = kind === 'wh' ? wh : kind === 'pay' ? pay : seller;
    if (!ids.length) return undefined;
    const name = (id: string) =>
      kind === 'wh'
        ? options.warehouses.find((w) => w.id === id)?.name
        : kind === 'pay'
          ? options.paymentMethods.find((p) => p.code === id)?.display_name
          : options.sellers.find((x) => x.id === id)?.full_name;
    return ids.length === 1 ? name(ids[0]) : `${name(ids[0]) ?? ''} +${ids.length - 1}`;
  };

  const rows: { kind: 'wh' | 'pay' | 'seller'; title: string }[] = [
    { kind: 'wh', title: t('tx_store') },
    { kind: 'pay', title: t('tx_payment_type') },
    { kind: 'seller', title: t('tx_seller') },
  ];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-porcelain animate-fade-in md:inset-y-0 md:left-auto md:w-[420px] md:shadow-2xl">
      <div className="flex items-center rounded-b-3xl bg-surface px-2 py-3 shadow-sm">
        <button
          type="button"
          onClick={picker ? () => setPicker(null) : onClose}
          aria-label={t('back')}
          className="flex h-10 w-10 items-center justify-center text-rose"
        >
          <ChevronLeft size={26} />
        </button>
        <p className={`flex-1 text-center text-lg font-semibold text-ink ${pickerData ? '' : 'pr-10'}`}>
          {pickerData ? pickerData.title : t('tx_filters')}
        </p>
        {pickerData && (
          <button
            type="button"
            onClick={() => {
              pickerData.set(draft);
              setPicker(null);
            }}
            className="px-3 text-[16px] font-semibold text-rose"
          >
            {t('save')}
          </button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-0 py-4">
        {pickerData ? (
          <div className="overflow-hidden rounded-3xl bg-surface">
            {(
              <div className="p-4">
                <input type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t('search')}
                  className="h-12 w-full rounded-2xl bg-ink/[0.05] px-4 text-[15px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/40"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => setDraft(draft.length === pickerData.items.length ? [] : pickerData.items.map((i) => i.id))}
              className="flex w-full items-center justify-between border-b border-ink/[0.06] px-5 py-4 text-left text-[15px] font-medium text-rose"
            >
              {draft.length === pickerData.items.length ? t('tx_unselect_all') : t('tx_select_all')}
            </button>
            {pickerData.items
              .filter((it) => !q.trim() || it.label.toLowerCase().includes(q.trim().toLowerCase()))
              .map((it) => {
                const on = draft.includes(it.id);
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setDraft((d) => (on ? d.filter((x) => x !== it.id) : [...d, it.id]))}
                    className="flex w-full items-center justify-between border-b border-ink/[0.06] px-5 py-4 text-left text-[15px] text-ink last:border-0"
                  >
                    {it.label}
                    {on && <Check size={22} strokeWidth={2.5} className="shrink-0 text-rose" />}
                  </button>
                );
              })}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setOnline((v) => !v)}
              aria-pressed={online}
              className="flex w-full items-center justify-between gap-3 rounded-3xl bg-surface px-5 py-5 text-left"
            >
              <span className="min-w-0">
                <span className="block text-lg font-semibold text-ink">Sayt orqali sotuv</span>
                <span className="block text-[13px] text-warm-gray">Faqat bot, onlayn do&apos;kon va marketpleys buyurtmalari</span>
              </span>
              <span className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${online ? 'bg-rose' : 'bg-ink/15'}`}>
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${online ? 'left-[24px]' : 'left-1'}`} />
              </span>
            </button>
            {rows.map((r) => (
              <button
                key={r.kind}
                type="button"
                onClick={() => openPicker(r.kind)}
                className="flex w-full items-center justify-between rounded-3xl bg-surface px-5 py-6 text-left"
              >
                <span className="text-lg font-semibold text-ink">{r.title}</span>
                <span className="flex items-center gap-1 text-[15px] text-rose">
                  <span className="max-w-[160px] truncate">{labelOf(r.kind) ?? t('tx_choose')}</span>
                  <ChevronRight size={20} />
                </span>
              </button>
            ))}

            <div className="rounded-3xl bg-surface pb-5">
              <p className="border-b border-ink/[0.06] px-5 py-5 text-lg font-semibold text-ink">{t('tx_check_amount')}</p>
              <div className="flex gap-3 px-5 pt-4">
                <input
                  inputMode="numeric"
                  value={min}
                  onChange={(e) => setMin(e.target.value.replace(/[^\d\s]/g, ''))}
                  placeholder={t('tx_from')}
                  className="w-full rounded-2xl bg-ink/[0.05] px-4 py-4 text-[15px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/40"
                />
                <input
                  inputMode="numeric"
                  value={max}
                  onChange={(e) => setMax(e.target.value.replace(/[^\d\s]/g, ''))}
                  placeholder={t('tx_to')}
                  className="w-full rounded-2xl bg-ink/[0.05] px-4 py-4 text-[15px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/40"
                />
              </div>
            </div>
          </>
        )}
      </div>

      {!pickerData && (
        <div
          className="flex gap-3 rounded-t-3xl bg-surface px-4 pt-4"
          style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={!dirty}
            onClick={() => onApply({ warehouseId: undefined, paymentType: undefined, cashierId: undefined, amountMin: undefined, amountMax: undefined, online: undefined })}
            className="flex-1 rounded-2xl bg-ink/[0.05] py-4 text-[15px] font-semibold text-ink/70 disabled:text-ink/30"
          >
            {t('tx_reset_all')}
          </button>
          <button
            type="button"
            onClick={() =>
              onApply({
                warehouseId: wh.length ? wh.join(',') : undefined,
                paymentType: pay.length ? pay.join(',') : undefined,
                cashierId: seller.length ? seller.join(',') : undefined,
                amountMin: toNum(min),
                amountMax: toNum(max),
                online: online || undefined,
              })
            }
            className="flex-1 rounded-2xl bg-rose py-4 text-[15px] font-semibold text-white"
          >
            {t('apply_button')}
          </button>
        </div>
      )}
    </div>
  );
}
