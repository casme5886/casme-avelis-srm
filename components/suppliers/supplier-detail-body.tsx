'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SupplierForm } from '@/components/suppliers/supplier-form';
import { SupplierArchiveButton } from '@/components/suppliers/supplier-archive-button';
import { TableScroll } from '@/components/ui/table-scroll';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatDate } from '@/lib/utils/format';

const PO_STATUS_TONE: Record<string, 'neutral' | 'positive' | 'warning' | 'accent'> = {
  draft: 'neutral',
  pending: 'warning',
  in_transit: 'accent',
  received: 'positive',
  cancelled: 'neutral',
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function SupplierDetailBody({
  supplier,
  performance,
  purchaseOrders,
  isAdmin,
}: {
  supplier: any;
  performance: any;
  purchaseOrders: any[];
  isAdmin: boolean;
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{supplier.name}</h1>

        <Card>
          <CardHeader>
            <CardTitle>{t('edit_info')}</CardTitle>
          </CardHeader>
          <CardContent>
            <SupplierForm supplier={supplier} />
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>{t('purchase_orders')}</CardTitle>
          </CardHeader>
          <div className="hidden md:block">
          <TableScroll>
          <table className="w-full text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-2 font-medium">{t('date_col')}</th>
                <th className="px-4 py-2 font-medium">{t('expected_date')}</th>
                <th className="px-4 py-2 font-medium">{t('status')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('item_count')}</th>
              </tr>
            </thead>
            <tbody>
              {purchaseOrders.map((po: any) => (
                <tr key={po.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-2 font-data text-warm-gray">
                    {formatDate(po.created_at)}
                  </td>
                  <td className="px-4 py-2 font-data text-warm-gray">
                    {po.expected_date ? formatDate(po.expected_date) : '—'}
                  </td>
                  <td className="px-4 py-2">
                    <Badge tone={PO_STATUS_TONE[po.status] ?? 'neutral'}>{po.status}</Badge>
                  </td>
                  <td className="px-4 py-2 text-right font-data">{po.purchase_order_items?.[0]?.count ?? 0}</td>
                </tr>
              ))}
              {purchaseOrders.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-warm-gray">
                    {t('no_po_yet')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </TableScroll>
          </div>

          {/* ✅ YANGI: mobil karta-ro'yxat. */}
          <ul className="divide-y divide-ink/5 md:hidden">
            {purchaseOrders.map((po: any) => (
              <li key={po.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-data text-sm text-ink">{formatDate(po.created_at)}</p>
                  <p className="text-xs text-warm-gray">
                    {po.expected_date ? formatDate(po.expected_date) : '—'} · {po.purchase_order_items?.[0]?.count ?? 0} {t('item_count')}
                  </p>
                </div>
                <Badge tone={PO_STATUS_TONE[po.status] ?? 'neutral'}>{po.status}</Badge>
              </li>
            ))}
            {purchaseOrders.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-warm-gray">{t('no_po_yet')}</li>
            )}
          </ul>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t('performance')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {performance ? (
              <>
                <div className="flex justify-between">
                  <span className="text-warm-gray">{t('received_po')}</span>
                  <span className="font-data">{performance.total_received_orders}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-warm-gray">{t('on_time')}</span>
                  <span className="font-data">{performance.on_time_percent ?? '—'}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-warm-gray">{t('avg_delivery')}</span>
                  <span className="font-data">
                    {performance.avg_lead_time_days ?? '—'} {t('days_word')}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-warm-gray">{t('no_data_yet')}</p>
            )}
          </CardContent>
        </Card>

        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle>{t('danger_zone')}</CardTitle>
            </CardHeader>
            <CardContent>
              <SupplierArchiveButton supplierId={supplier.id} name={supplier.name} />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
