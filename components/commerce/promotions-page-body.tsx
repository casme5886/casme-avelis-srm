'use client';

import Link from 'next/link';
import { Tag, CheckCircle2, XCircle, Plus, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatDate, formatNumber } from '@/lib/utils/format';

const MECHANISM_KEY: Record<string, TranslationKey> = {
  percent_discount: 'mechanism_percent',
  fixed_discount: 'mechanism_fixed',
  buy_x_get_y: 'mechanism_buy_x_get_y',
  free_gift: 'mechanism_free_gift',
};

export function PromotionsPageBody({
  promotions,
  pagination,
  activeCount,
  totalCount,
  searchTerm,
  usageMap,
}: {
  promotions: any[];
  pagination: { page: number; totalPages: number; total: number };
  activeCount: number;
  totalCount: number;
  searchTerm?: string;
  usageMap: Record<string, { count: number; totalDiscount: number }>;
}) {
  const { t } = useTranslation();

  function discountValueLabel(p: any) {
    if (p.mechanism === 'percent_discount' && p.discount_percent) return `${p.discount_percent}%`;
    if (p.mechanism === 'fixed_discount' && p.discount_amount) return `${formatNumber(Number(p.discount_amount))} ${t('som')}`;
    if (p.mechanism === 'buy_x_get_y' && p.buy_quantity && p.get_quantity) {
      return `${p.buy_quantity}+${p.get_quantity}`;
    }
    return '—';
  }

  const exportData = promotions.map((p: any) => ({
    Kod: p.code,
    Nomi: p.name,
    Turi: MECHANISM_KEY[p.mechanism] ? t(MECHANISM_KEY[p.mechanism]) : p.mechanism,
    Chegirma: discountValueLabel(p),
    Boshlanish: p.starts_at ?? '',
    Tugash: p.ends_at ?? '',
    Ishlatilgan: usageMap[p.id]?.count ?? 0,
    'Jami berilgan chegirma': usageMap[p.id]?.totalDiscount ?? 0,
    Holat: p.is_active ? 'Faol' : 'Nofaol',
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('promotions_title')}</h1>
          <p className="text-sm text-warm-gray">{t('promotions_subtitle')}</p>
        </div>
        <Link href="/promotions/new">
          <Button>
            <Plus size={16} className="mr-1.5" />
            {t('new_promo')}
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label={t('total_promo')} value={pagination.total} suffix={t('unit_pieces')} tone="rose" icon={<Tag size={20} />} />
        <KpiCard label={t('active')} value={activeCount} suffix={t('unit_pieces')} tone="sage" icon={<CheckCircle2 size={20} />} />
        <KpiCard label={t('inactive')} value={totalCount - activeCount} suffix={t('unit_pieces')} tone="amber" icon={<XCircle size={20} />} />
      </div>

      <form className="max-w-sm">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            name="q"
            defaultValue={searchTerm}
            placeholder={t('search')}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5.5 pl-9 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
        </div>
      </form>

      <Card className="overflow-hidden">
        {promotions.length === 0 ? (
          <EmptyState title={t('promo_not_found')} description={t('promo_not_found_desc')} />
        ) : (
          <>
            <div className="flex justify-end border-b border-ink/10 px-4 py-2">
              <ExportButtons filename="promo-kodlar" data={exportData} />
            </div>
            <div className="hidden md:block">
            <TableScroll>
              <table className="w-full min-w-[760px] text-sm">
                <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t('code')}</th>
                    <th className="px-4 py-3 font-medium">{t('name')}</th>
                    <th className="px-4 py-3 font-medium">{t('type')}</th>
                    <th className="px-4 py-3 text-right font-medium">{t('discount_value_col')}</th>
                    <th className="px-4 py-3 font-medium">{t('start_date_col')}</th>
                    <th className="px-4 py-3 font-medium">{t('validity')}</th>
                    <th className="px-4 py-3 text-right font-medium">{t('usage_count_col')}</th>
                    <th className="px-4 py-3 font-medium">{t('status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {promotions.map((p: any) => (
                    <tr key={p.id} className="border-b border-ink/5 last:border-0 hover:bg-rose-soft/30">
                      <td className="px-4 py-3">
                        <Link href={`/promotions/${p.id}`} className="font-data text-rose hover:underline">
                          {p.code}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-ink">{p.name}</td>
                      <td className="px-4 py-3">
                        <Badge tone="accent">{MECHANISM_KEY[p.mechanism] ? t(MECHANISM_KEY[p.mechanism]) : p.mechanism}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-data font-medium">{discountValueLabel(p)}</td>
                      <td className="px-4 py-3 text-warm-gray">
                        {p.starts_at ? formatDate(p.starts_at) : '—'}
                      </td>
                      <td className="px-4 py-3 text-warm-gray">
                        {p.ends_at ? formatDate(p.ends_at) : t('unlimited')}
                      </td>
                      <td className="px-4 py-3 text-right font-data">
                        {usageMap[p.id]?.count ?? 0}
                        {p.usage_limit_total ? (
                          <span className="text-warm-gray"> / {p.usage_limit_total}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={p.is_active ? 'positive' : 'neutral'}>{p.is_active ? t('active') : t('inactive')}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            </div>

            {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga kod, nom,
                chegirma va holat bilan qator. */}
            <ul className="divide-y divide-ink/5 md:hidden">
              {promotions.map((p: any) => (
                <li key={p.id}>
                  <Link
                    href={`/promotions/${p.id}`}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors active:bg-rose-soft/30"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink/5 text-warm-gray">
                      <Tag size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-ink">{p.name}</p>
                        <Badge tone={p.is_active ? 'positive' : 'neutral'}>
                          {p.is_active ? t('active') : t('inactive')}
                        </Badge>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="font-data text-xs text-rose">{p.code}</span>
                        <Badge tone="accent">{MECHANISM_KEY[p.mechanism] ? t(MECHANISM_KEY[p.mechanism]) : p.mechanism}</Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warm-gray">
                        <span className="font-data font-medium text-ink">{discountValueLabel(p)}</span>
                        <span>
                          {usageMap[p.id]?.count ?? 0}
                          {p.usage_limit_total ? ` / ${p.usage_limit_total}` : ''} {t('usage_count_col')}
                        </span>
                        <span>{p.ends_at ? formatDate(p.ends_at) : t('unlimited')}</span>
                      </div>
                    </div>
                  </Link>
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
