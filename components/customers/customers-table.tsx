'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserRound, ArrowUpDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { CustomerQuickViewDrawer } from './customer-quick-view-drawer';
import { formatNumber, formatDate } from '@/lib/utils/format';

const SOURCE_KEY: Record<string, TranslationKey | undefined> = {
  offline: 'source_offline',
  boshqa: 'source_other',
};

type PurchaseStats = { totalSpent: number; orderCount: number; lastPurchaseAt: string | null };

export function CustomersTable({
  customers,
  purchaseStats,
  sortBy,
  sortDir,
}: {
  customers: any[];
  purchaseStats: Record<string, PurchaseStats>;
  sortBy?: string;
  sortDir?: string;
}) {
  const [quickViewId, setQuickViewId] = useState<string | null>(null);
  const { t } = useTranslation();
  const router = useRouter();

  function sortLink(key: 'name' | 'debt' | 'bonus') {
    const params = new URLSearchParams(window.location.search);
    const nextDir = sortBy === key && sortDir !== 'desc' ? 'desc' : 'asc';
    params.set('sortBy', key);
    params.set('sortDir', nextDir);
    router.push(`?${params.toString()}`);
  }

  const exportData = customers.map((c) => {
    const stats = purchaseStats[c.id];
    return {
      Ism: c.full_name,
      Telefon: c.phone,
      Manba: c.source ?? '',
      Daraja: c.loyalty_tiers?.name ?? '',
      Qarz: Number(c.total_debt),
      Bonus: Number(c.bonus_balance),
      'Jami xarid': stats?.totalSpent ?? 0,
      Buyurtmalar: stats?.orderCount ?? 0,
      'Oxirgi xarid': stats?.lastPurchaseAt ?? '',
    };
  });

  if (customers.length === 0) {
    return <EmptyState title={t('customer_not_found')} description={t('try_different_search')} />;
  }

  return (
    <>
      <div className="flex justify-end border-b border-ink/10 px-4 py-2">
        <ExportButtons filename="mijozlar" data={exportData} />
      </div>
      <TableScroll>
        <table className="w-full min-w-[920px] text-sm">
          <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
            <tr>
              <th className="px-4 py-3 font-medium">
                <button onClick={() => sortLink('name')} className="flex items-center gap-1 hover:text-ink">
                  {t('full_name')}
                  <ArrowUpDown size={11} />
                </button>
              </th>
              <th className="px-4 py-3 font-medium">{t('phone')}</th>
              <th className="px-4 py-3 font-medium">{t('source')}</th>
              <th className="px-4 py-3 font-medium">{t('tier')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('total_spent_col')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('order_count_col')}</th>
              <th className="px-4 py-3 font-medium">{t('last_purchase_col')}</th>
              <th className="px-4 py-3 text-right font-medium">
                <button onClick={() => sortLink('debt')} className="ml-auto flex items-center gap-1 hover:text-ink">
                  {t('debt')}
                  <ArrowUpDown size={11} />
                </button>
              </th>
              <th className="px-4 py-3 text-right font-medium">
                <button onClick={() => sortLink('bonus')} className="ml-auto flex items-center gap-1 hover:text-ink">
                  {t('bonus')}
                  <ArrowUpDown size={11} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => {
              const stats = purchaseStats[c.id];
              return (
                <tr
                  key={c.id}
                  className="group cursor-pointer border-b border-ink/5 transition-colors last:border-0 hover:bg-rose-soft/30"
                  onClick={() => setQuickViewId(c.id)}
                >
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2 font-medium text-ink group-hover:text-rose">
                      <UserRound size={15} className="text-warm-gray" />
                      {c.full_name}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-data text-warm-gray">{c.phone}</td>
                  <td className="px-4 py-3">
                    {c.source ? (
                      <Badge tone="neutral">{SOURCE_KEY[c.source] ? t(SOURCE_KEY[c.source]!) : c.source}</Badge>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {c.loyalty_tiers ? <Badge tone="accent">{c.loyalty_tiers.name}</Badge> : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-data">{formatNumber(stats?.totalSpent ?? 0)}</td>
                  <td className="px-4 py-3 text-right font-data">{stats?.orderCount ?? 0}</td>
                  <td className="px-4 py-3 text-warm-gray">
                    {stats?.lastPurchaseAt ? formatDate(stats.lastPurchaseAt) : t('never_purchased')}
                  </td>
                  <td className="px-4 py-3 text-right font-data">
                    {c.total_debt > 0 ? (
                      <span className="text-amber">{formatNumber(Number(c.total_debt))}</span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-data text-sage">
                    {formatNumber(Number(c.bonus_balance))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>

      <CustomerQuickViewDrawer customerId={quickViewId} onClose={() => setQuickViewId(null)} />
    </>
  );
}
