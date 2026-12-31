'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Gift, Wallet, CheckCircle2, Plus, ArrowUpDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { GiftCardBalanceCheck } from '@/components/commerce/gift-card-balance-check';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatNumber, formatDate } from '@/lib/utils/format';

const STATUS_TONE: Record<string, 'neutral' | 'positive' | 'warning'> = {
  active: 'positive',
  used: 'neutral',
  expired: 'warning',
};

const STATUS_KEY: Record<string, TranslationKey> = {
  active: 'active',
  used: 'used',
  expired: 'expired',
};

export function GiftCardsPageBody({
  giftCards,
  pagination,
  activeCount,
  activeBalance,
  searchTerm,
  statusFilter,
  sortBy,
  sortDir,
}: {
  giftCards: any[];
  pagination: { page: number; totalPages: number; total: number };
  activeCount: number;
  activeBalance: number;
  searchTerm?: string;
  statusFilter?: string;
  sortBy?: string;
  sortDir?: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();

  function sortLink(key: 'date' | 'balance') {
    const params = new URLSearchParams(window.location.search);
    const nextDir = sortBy === key && sortDir !== 'desc' ? 'desc' : 'asc';
    params.set('sortBy', key);
    params.set('sortDir', nextDir);
    router.push(`?${params.toString()}`);
  }

  const exportData = giftCards.map((gc: any) => ({
    Kod: gc.code,
    'Boshlang\'ich balans': Number(gc.initial_balance),
    Qolgan: Number(gc.remaining_balance),
    Egasi: gc.customers?.full_name ?? '',
    Chiqarilgan: gc.created_at,
    Muddati: gc.expires_at ?? '',
    Holat: STATUS_KEY[gc.status] ? t(STATUS_KEY[gc.status]) : gc.status,
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('gift_cards_title')}</h1>
          <p className="text-sm text-warm-gray">{t('gift_cards_subtitle')}</p>
        </div>
        <Link href="/gift-cards/new">
          <Button>
            <Plus size={16} className="mr-1.5" />
            {t('new_gift_card')}
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label={t('total_gift_cards')} value={pagination.total} suffix={t('unit_pieces')} tone="rose" icon={<Gift size={20} />} />
        <KpiCard label={t('active')} value={activeCount} suffix={t('unit_pieces')} tone="sage" icon={<CheckCircle2 size={20} />} />
        <KpiCard label={t('active_balance')} value={activeBalance} tone="sage" icon={<Wallet size={20} />} />
      </div>

      <Card>
        <div className="p-4">
          <GiftCardBalanceCheck />
        </div>
      </Card>

      <form className="flex flex-wrap gap-3">
        <input
          type="search"
          name="q"
          defaultValue={searchTerm}
          placeholder={t('search_by_code')}
          className="max-w-sm flex-1 rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        />
        <select
          name="status"
          defaultValue={statusFilter ?? ''}
          className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        >
          <option value="">{t('all_statuses')}</option>
          <option value="active">{t('active')}</option>
          <option value="used">{t('used')}</option>
          <option value="expired">{t('expired')}</option>
        </select>
        <Button type="submit" variant="secondary">
          {t('filter_button')}
        </Button>
      </form>

      <Card className="overflow-hidden">
        {giftCards.length === 0 ? (
          <EmptyState title={t('gift_card_not_found')} description={t('gift_card_not_found_desc')} />
        ) : (
          <>
            <div className="flex justify-end border-b border-ink/10 px-4 py-2">
              <ExportButtons filename="gift-kartalar" data={exportData} />
            </div>
            <div className="hidden md:block">
            <TableScroll>
              <table className="w-full min-w-[760px] text-sm">
                <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t('code')}</th>
                    <th className="px-4 py-3 text-right font-medium">{t('starting_balance')}</th>
                    <th className="px-4 py-3 text-right font-medium">
                      <button onClick={() => sortLink('balance')} className="ml-auto flex items-center gap-1 hover:text-ink">
                        {t('remaining')}
                        <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">{t('owner')}</th>
                    <th className="px-4 py-3 font-medium">
                      <button onClick={() => sortLink('date')} className="flex items-center gap-1 hover:text-ink">
                        {t('issued_date_col')}
                        <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">{t('expires_col')}</th>
                    <th className="px-4 py-3 font-medium">{t('status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {giftCards.map((gc: any) => (
                    <tr key={gc.id} className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30">
                      <td className="px-4 py-3 font-data text-ink">{gc.code}</td>
                      <td className="px-4 py-3 text-right font-data">{formatNumber(Number(gc.initial_balance))}</td>
                      <td className="px-4 py-3 text-right font-data font-medium">
                        {formatNumber(Number(gc.remaining_balance))}
                      </td>
                      <td className="px-4 py-3 text-warm-gray">{gc.customers?.full_name ?? '—'}</td>
                      <td className="px-4 py-3 text-warm-gray">{formatDate(gc.created_at)}</td>
                      <td className="px-4 py-3 text-warm-gray">
                        {gc.expires_at ? formatDate(gc.expires_at) : t('no_expiry')}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[gc.status] ?? 'neutral'}>
                          {STATUS_KEY[gc.status] ? t(STATUS_KEY[gc.status]) : gc.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            </div>

            {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga kod, egasi,
                balans va holat bilan qator. */}
            <ul className="divide-y divide-ink/5 md:hidden">
              {giftCards.map((gc: any) => (
                <li key={gc.id} className="flex items-start gap-3 px-4 py-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink/5 text-warm-gray">
                    <Gift size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate font-data text-sm font-semibold text-ink">{gc.code}</p>
                      <Badge tone={STATUS_TONE[gc.status] ?? 'neutral'}>
                        {STATUS_KEY[gc.status] ? t(STATUS_KEY[gc.status]) : gc.status}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-data text-sm font-semibold text-rose">
                      {formatNumber(Number(gc.remaining_balance))}{' '}
                      <span className="text-xs font-normal text-warm-gray">
                        / {formatNumber(Number(gc.initial_balance))}
                      </span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                      {gc.customers?.full_name && <span>{gc.customers.full_name}</span>}
                      <span>{formatDate(gc.created_at)}</span>
                      {gc.expires_at && <span>{t('expires_col')}: {formatDate(gc.expires_at)}</span>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
