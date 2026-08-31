'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Truck, ArrowUpDown, Archive, RotateCcw } from 'lucide-react';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { archiveSupplierAction, restoreSupplierAction } from '@/lib/actions/suppliers';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { SupplierQuickViewDrawer } from './supplier-quick-view-drawer';
import { formatNumber } from '@/lib/utils/format';

export function SuppliersTable({
  suppliers,
  productCounts,
  performanceMap,
  showArchived,
  sortBy,
  sortDir,
}: {
  suppliers: any[];
  productCounts: Record<string, number>;
  performanceMap: Record<string, { onTimePercent: number | null; avgLeadTimeDays: number | null; totalOrders: number }>;
  showArchived?: boolean;
  sortBy?: string;
  sortDir?: string;
}) {
  const [quickViewId, setQuickViewId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();

  function sortLink(key: 'name' | 'debt') {
    const params = new URLSearchParams(window.location.search);
    const nextDir = sortBy === key && sortDir !== 'desc' ? 'desc' : 'asc';
    params.set('sortBy', key);
    params.set('sortDir', nextDir);
    router.push(`?${params.toString()}`);
  }

  async function handleToggleArchive(id: string, isArchived: boolean) {
    setTogglingId(id);
    try {
      if (isArchived) {
        await restoreSupplierAction(id);
      } else {
        await archiveSupplierAction(id);
      }
      showToast(t('status_updated'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setTogglingId(null);
    }
  }

  const exportData = suppliers.map((s) => {
    const perf = performanceMap[s.id];
    return {
      Nomi: s.name,
      Telefon: s.phone ?? '',
      Manzil: s.address ?? '',
      'Bizning qarzimiz': Number(s.total_debt),
      Mahsulotlar: productCounts[s.id] ?? 0,
      'Vaqtida yetkazish %': perf?.onTimePercent ?? '',
      'O\'rtacha muddat (kun)': perf?.avgLeadTimeDays ?? '',
    };
  });

  if (suppliers.length === 0) {
    return <EmptyState title={t('supplier_not_found')} description={t('try_different_search')} />;
  }

  return (
    <>
      <div className="flex justify-end border-b border-ink/10 px-4 py-2">
        <ExportButtons filename="yetkazib-beruvchilar" data={exportData} />
      </div>
      <div className="hidden md:block">
      <TableScroll>
        <table className="w-full min-w-[840px] text-sm">
          <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
            <tr>
              <th className="px-4 py-3 font-medium">
                <button onClick={() => sortLink('name')} className="flex items-center gap-1 hover:text-ink">
                  {t('name')}
                  <ArrowUpDown size={11} />
                </button>
              </th>
              <th className="px-4 py-3 font-medium">{t('phone')}</th>
              <th className="px-4 py-3 font-medium">{t('address')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('product_count_col')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('on_time_percent_col')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('avg_lead_time_col')}</th>
              <th className="px-4 py-3 text-right font-medium">
                <button onClick={() => sortLink('debt')} className="ml-auto flex items-center gap-1 hover:text-ink">
                  {t('our_debt_short')}
                  <ArrowUpDown size={11} />
                </button>
              </th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => {
              const perf = performanceMap[s.id];
              return (
                <tr
                  key={s.id}
                  className="group cursor-pointer border-b border-ink/5 transition-colors last:border-0 hover:bg-rose-soft/30"
                  onClick={() => setQuickViewId(s.id)}
                >
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2 font-medium text-ink group-hover:text-rose">
                      <Truck size={15} className="text-warm-gray" />
                      {s.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-data text-warm-gray">{s.phone ?? '—'}</td>
                  <td className="px-4 py-3 text-warm-gray">{s.address ?? '—'}</td>
                  <td className="px-4 py-3 text-right font-data">{productCounts[s.id] ?? 0}</td>
                  <td className="px-4 py-3 text-right font-data">
                    {perf?.onTimePercent !== null && perf?.onTimePercent !== undefined
                      ? `${perf.onTimePercent}%`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-data text-warm-gray">
                    {perf?.avgLeadTimeDays !== null && perf?.avgLeadTimeDays !== undefined
                      ? `${perf.avgLeadTimeDays} ${t('days_unit')}`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-data">{formatNumber(Number(s.total_debt))}</td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => handleToggleArchive(s.id, showArchived ?? false)}
                      disabled={togglingId === s.id}
                      title={showArchived ? t('unarchive') : t('archive')}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-warm-gray opacity-0 transition-all hover:bg-ink/5 hover:text-ink group-hover:opacity-100"
                    >
                      {showArchived ? <RotateCcw size={14} /> : <Archive size={14} />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
      </div>

      {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga nom, telefon,
          manzil va asosiy ko'rsatkichlar bilan qator. */}
      <ul className="divide-y divide-ink/5 md:hidden">
        {suppliers.map((s) => {
          const perf = performanceMap[s.id];
          return (
            <li key={s.id}>
              <button
                onClick={() => setQuickViewId(s.id)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors active:bg-rose-soft/30"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink/5 text-warm-gray">
                  <Truck size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="min-w-0 truncate text-sm font-semibold text-ink">{s.name}</p>
                  <p className="mt-0.5 font-data text-xs text-warm-gray">{s.phone ?? '—'}</p>
                  {s.address && <p className="mt-0.5 truncate text-xs text-warm-gray">{s.address}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="text-warm-gray">
                      {productCounts[s.id] ?? 0} {t('product_count_col')}
                    </span>
                    {perf?.onTimePercent !== null && perf?.onTimePercent !== undefined && (
                      <span className="text-warm-gray">{perf.onTimePercent}% {t('on_time_percent_col')}</span>
                    )}
                    {Number(s.total_debt) > 0 && (
                      <span className="font-data text-amber">
                        {t('our_debt_short')}: {formatNumber(Number(s.total_debt))}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      <SupplierQuickViewDrawer supplierId={quickViewId} onClose={() => setQuickViewId(null)} />
    </>
  );
}
