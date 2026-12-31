'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useMemo, useState, useTransition } from 'react';
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  X,
  Ban,
  ArrowUpDown,
} from 'lucide-react';
import { cancelOrderAction } from '@/lib/actions/orders';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { OrderQuickViewDrawer } from './order-quick-view-drawer';
import { formatNumber, formatDate } from '@/lib/utils/format';
import { matchesQuery } from '@/lib/search';

type Order = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  total_amount: number;
  created_at: string;
  customers: { full_name: string; phone: string } | null;
  order_items: { count: number }[];
};

const STATUS_TONE: Record<string, 'neutral' | 'positive' | 'warning' | 'accent'> = {
  new: 'accent',
  processing: 'warning',
  completed: 'positive',
  cancelled: 'neutral',
  returned: 'warning',
};

const STATUS_KEY: Record<string, TranslationKey> = {
  new: 'status_new',
  processing: 'status_processing',
  completed: 'status_completed',
  cancelled: 'status_cancelled',
  returned: 'status_returned',
};

const PAYMENT_TONE: Record<string, 'neutral' | 'positive' | 'warning'> = {
  unpaid: 'warning',
  partial: 'warning',
  paid: 'positive',
};

const PAYMENT_KEY: Record<string, TranslationKey> = {
  unpaid: 'unpaid',
  partial: 'partial',
  paid: 'paid',
};

const PAGE_SIZE = 15;
type SortKey = 'date' | 'amount';

export function OrdersExplorer({ orders, canManage }: { orders: Order[]; canManage: boolean }) {
  const { showToast } = useToast();
  const { t } = useTranslation();
  const [isPending, startTransition] = useTransition();

  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quickViewId, setQuickViewId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
    setPage(1);
  }

  const filtered = useMemo(() => {
    let result = orders;

    if (searchTerm.trim()) {
      result = result.filter((o) => matchesQuery(searchTerm, o.order_number, o.customers?.full_name, o.customers?.phone));
    }
    if (fromDate) result = result.filter((o) => o.created_at >= fromDate);
    if (toDate) result = result.filter((o) => o.created_at <= `${toDate}T23:59:59`);
    if (statusFilter) result = result.filter((o) => o.status === statusFilter);
    if (paymentFilter) result = result.filter((o) => o.payment_status === paymentFilter);

    const sorted = [...result].sort((a, b) => {
      const cmp =
        sortKey === 'amount'
          ? Number(a.total_amount) - Number(b.total_amount)
          : a.created_at.localeCompare(b.created_at);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [orders, searchTerm, fromDate, toDate, statusFilter, paymentFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const activeFilterCount = [fromDate, toDate, statusFilter, paymentFilter].filter(Boolean).length;

  function resetFilters() {
    setFromDate('');
    setToDate('');
    setStatusFilter('');
    setPaymentFilter('');
    setPage(1);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const exportData = filtered.map((o) => ({
    'Order raqami': o.order_number,
    Mijoz: o.customers?.full_name ?? '',
    Holat: o.status,
    'To\'lov': o.payment_status,
    Summa: o.total_amount,
    Sana: o.created_at,
  }));

  async function handleBulkCancel() {
    if (!await confirmDialog(`${selectedIds.size}`)) return;
    startTransition(async () => {
      let ok = 0;
      for (const id of selectedIds) {
        try {
          await cancelOrderAction(id);
          ok++;
        } catch {
          /* keyingisiga o'tamiz */
        }
      }
      showToast(`${ok}/${selectedIds.size} ${t('orders_cancelled_toast')}`, ok === selectedIds.size ? 'success' : 'error');
      setSelectedIds(new Set());
    });
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-[72px] z-30 sm:top-16 -mx-4 space-y-3 bg-porcelain/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder={t('order_search_placeholder')}
              className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5.5 pl-9 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
          </div>

          <button
            onClick={() => setShowFilters((v) => !v)}
            className="flex items-center justify-center gap-2 rounded-lg border border-ink/10 bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-ink/5"
          >
            <SlidersHorizontal size={15} />
            {t('filters')}
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose px-1 text-xs text-white">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown size={14} className={`transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>

          <ExportButtons filename="buyurtmalar" data={exportData} />
        </div>

        {showFilters && (
          <Card className="animate-slide-up p-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-warm-gray">{t('date_from')}</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-warm-gray">{t('date_to')}</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-warm-gray">{t('status')}</label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                >
                  <option value="">{t('all')}</option>
                  <option value="new">{t('status_new')}</option>
                  <option value="processing">{t('status_processing')}</option>
                  <option value="completed">{t('status_completed')}</option>
                  <option value="cancelled">{t('status_cancelled')}</option>
                  <option value="returned">{t('status_returned')}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-warm-gray">{t('payment_status')}</label>
                <select
                  value={paymentFilter}
                  onChange={(e) => {
                    setPaymentFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                >
                  <option value="">{t('all')}</option>
                  <option value="unpaid">{t('unpaid')}</option>
                  <option value="partial">{t('partial')}</option>
                  <option value="paid">{t('paid')}</option>
                </select>
              </div>
            </div>
            {activeFilterCount > 0 && (
              <button onClick={resetFilters} className="mt-3 flex items-center gap-1 text-xs font-medium text-rose hover:underline">
                <X size={13} /> {t('clear_filters')}
              </button>
            )}
          </Card>
        )}

        {canManage && selectedIds.size > 0 && (
          <div className="flex items-center justify-between rounded-lg border border-rose/20 bg-rose-soft px-4 py-2.5 animate-slide-up">
            <span className="text-sm font-medium text-rose">
              {selectedIds.size} {t('selected_count')}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setSelectedIds(new Set())}>
                {t('cancel')}
              </Button>
              <Button size="sm" variant="danger" onClick={handleBulkCancel} disabled={isPending}>
                <Ban size={14} className="mr-1.5" />
                {t('bulk_cancel_button')}
              </Button>
            </div>
          </div>
        )}
      </div>

      <Card className="overflow-hidden">
        {pageItems.length === 0 ? (
          <EmptyState
            title={t('orders_not_found')}
            description={searchTerm || activeFilterCount > 0 ? t('try_different_search') : t('no_orders_placed')}
            action={
              (searchTerm || activeFilterCount > 0) && (
                <Button size="sm" variant="secondary" onClick={() => { setSearchTerm(''); resetFilters(); }}>
                  {t('clear_filters')}
                </Button>
              )
            }
          />
        ) : (
          <>
          <div className="hidden md:block">
          <TableScroll>
            <table className="w-full min-w-[820px] text-sm">
              <thead className="sticky top-0 z-10 border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
                <tr>
                  {canManage && (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={t('select_all')}
                        checked={pageItems.length > 0 && pageItems.every((o) => selectedIds.has(o.id))}
                        onChange={() =>
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            const all = pageItems.every((o) => next.has(o.id));
                            pageItems.forEach((o) => (all ? next.delete(o.id) : next.add(o.id)));
                            return next;
                          })
                        }
                        className="h-4 w-4 rounded border-ink/20 accent-rose"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3 font-medium">{t('order_col')}</th>
                  <th className="px-4 py-3 font-medium">{t('customer_col')}</th>
                  <th className="px-4 py-3 text-center font-medium">{t('items_col')}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    <button onClick={() => toggleSort('amount')} className="ml-auto flex items-center gap-1 hover:text-ink">
                      {t('amount_col')}
                      <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">{t('status')}</th>
                  <th className="px-4 py-3 font-medium">{t('payment_status')}</th>
                  <th className="px-4 py-3 font-medium">
                    <button onClick={() => toggleSort('date')} className="flex items-center gap-1 hover:text-ink">
                      {t('date_col')}
                      <ArrowUpDown size={11} />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((o) => (
                  <tr
                    key={o.id}
                    className="group cursor-pointer border-b border-ink/5 transition-colors last:border-0 hover:bg-rose-soft/30"
                    onClick={() => setQuickViewId(o.id)}
                  >
                    {canManage && (
                      <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={o.order_number}
                          checked={selectedIds.has(o.id)}
                          onChange={() => toggleSelect(o.id)}
                          className="h-4 w-4 rounded border-ink/20 accent-rose"
                        />
                      </td>
                    )}
                    <td className="px-4 py-2.5 font-data text-rose group-hover:underline">{o.order_number}</td>
                    <td className="px-4 py-2.5">
                      <p className="min-w-0 truncate font-medium text-ink">{o.customers?.full_name ?? '—'}</p>
                      <p className="text-xs text-warm-gray">{o.customers?.phone}</p>
                    </td>
                    <td className="px-4 py-2.5 text-center font-data text-warm-gray">{o.order_items?.[0]?.count ?? 0}</td>
                    <td className="px-4 py-2.5 text-right font-data">{formatNumber(Number(o.total_amount))}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={STATUS_TONE[o.status] ?? 'neutral'}>
                        {STATUS_KEY[o.status] ? t(STATUS_KEY[o.status]) : o.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={PAYMENT_TONE[o.payment_status] ?? 'neutral'}>
                        {PAYMENT_KEY[o.payment_status] ? t(PAYMENT_KEY[o.payment_status]) : o.payment_status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-warm-gray">{formatDate(o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          </div>

          {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga buyurtma
              raqami, mijoz, summa va holat bilan qator. */}
          <ul className="divide-y divide-ink/5 md:hidden">
            {pageItems.map((o) => (
              <li key={o.id}>
                <button
                  onClick={() => setQuickViewId(o.id)}
                  className="flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors active:bg-rose-soft/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-data text-sm font-semibold text-rose">{o.order_number}</span>
                    <span className="font-data text-sm font-semibold text-ink">
                      {formatNumber(Number(o.total_amount))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="min-w-0 truncate text-sm text-ink">{o.customers?.full_name ?? '—'}</p>
                      <p className="text-xs text-warm-gray">{o.customers?.phone}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone={STATUS_TONE[o.status] ?? 'neutral'}>
                        {STATUS_KEY[o.status] ? t(STATUS_KEY[o.status]) : o.status}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-warm-gray">
                    <Badge tone={PAYMENT_TONE[o.payment_status] ?? 'neutral'}>
                      {PAYMENT_KEY[o.payment_status] ? t(PAYMENT_KEY[o.payment_status]) : o.payment_status}
                    </Badge>
                    <span>{formatDate(o.created_at)}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          </>
        )}

        {filtered.length > 0 && (
          <div className="flex items-center justify-between border-t border-ink/10 px-4 py-3 text-sm">
            <p className="text-warm-gray">
              <span className="font-data">{filtered.length}</span> {t('of')}{' '}
              <span className="font-data">{(page - 1) * PAGE_SIZE + 1}</span>–
              <span className="font-data">{Math.min(page * PAGE_SIZE, filtered.length)}</span>
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t('previous')}
              </Button>
              <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                {t('next')}
              </Button>
            </div>
          </div>
        )}
      </Card>

      <OrderQuickViewDrawer orderId={quickViewId} onClose={() => setQuickViewId(null)} />
    </div>
  );
}
