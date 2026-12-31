'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { openInventoryCountAction } from '@/lib/actions/warehouse';
import { useTranslation } from '@/lib/i18n/language-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDateTime } from '@/lib/utils/format';

export function InventoryPageBody({
  counts,
  warehouses,
  canManage,
}: {
  counts: any[];
  warehouses: { id: string; name: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const { t } = useTranslation();

  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const hasOpenCount = counts.some((c: any) => c.status === 'open' && c.warehouse_id === warehouseId);

  async function handleStart() {
    setError(null);
    setIsPending(true);
    try {
      const countId = await openInventoryCountAction(warehouseId);
      router.push(`/warehouse/inventory/${countId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('inventory_title')}</h1>
        <p className="text-sm text-warm-gray">{t('inventory_subtitle')}</p>
      </div>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle>{t('new_count')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('select_warehouse')}</label>
                <select
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <Button size="sm" onClick={handleStart} disabled={isPending || hasOpenCount}>
                {t('start_count_button')}
              </Button>
            </div>
            {hasOpenCount && <p className="text-xs text-amber">{t('only_one_open_per_warehouse')}</p>}
            {error && <p className="text-sm text-red-700">{error}</p>}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('count_history')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {counts.length === 0 ? (
            <EmptyState title={t('no_counts_yet')} description="" />
          ) : (
            counts.map((c: any) => (
              <div
                key={c.id}
                className="flex flex-col gap-2 border-b border-ink/5 pb-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium text-ink">{c.warehouses?.name}</p>
                  <p className="text-xs text-warm-gray">
                    {t('started_by')}: {c.started_profile?.full_name ?? '—'} ·{' '}
                    {formatDateTime(c.started_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={c.status === 'open' ? 'warning' : 'positive'}>
                    {c.status === 'open' ? t('count_status_open') : t('count_status_closed')}
                  </Badge>
                  <Link href={`/warehouse/inventory/${c.id}`}>
                    <Button size="sm" variant="secondary">
                      {t('view_button')}
                    </Button>
                  </Link>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
