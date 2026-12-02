'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ImageOff, Printer } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OrderActions } from '@/components/orders/order-actions';
import { TableScroll } from '@/components/ui/table-scroll';
import { SaleDetailMobile, SaleEditHistory, EditSaleSheet, type SaleEdit } from '@/components/orders/sale-detail-mobile';
import { useRouter } from 'next/navigation';
import { PosReceipt } from '@/components/pos/pos-receipt';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import type { UserRole } from '@/lib/auth/get-current-user';
import { formatNumber, formatDate } from '@/lib/utils/format';

const STATUS_TONE: Record<string, 'neutral' | 'positive' | 'warning' | 'accent'> = {
  new: 'accent',
  processing: 'warning',
  completed: 'positive',
  cancelled: 'neutral',
  returned: 'neutral',
};

const STATUS_KEY: Record<string, TranslationKey> = {
  new: 'status_new',
  processing: 'status_processing',
  completed: 'status_completed',
  cancelled: 'status_cancelled',
  returned: 'status_returned',
};

const PAYMENT_KEY: Record<string, TranslationKey> = {
  unpaid: 'unpaid',
  partial: 'partial',
  paid: 'paid',
};

const FULFILLMENT_KEY: Record<string, TranslationKey> = {
  pending: 'status_pending',
  picking: 'status_picking',
  packed: 'status_packed',
  shipped: 'status_shipped',
  delivered: 'status_delivered',
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function OrderDetailBody({
  order,
  saleEdits = [],
  userRole,
  paymentMethods,
  coverImages,
  company,
  cashierNameFallback,
}: {
  order: any;
  saleEdits?: SaleEdit[];
  userRole: UserRole;
  paymentMethods: { code: string; display_name: string }[];
  coverImages: Record<string, { url: string; altText: string | null }>;
  company: {
    name: string | null;
    address: string | null;
    phone: string | null;
    taxId: string | null;
    legalEntityInfo: string | null;
    qrContent: string | null;
    footerText: string | null;
  };
  cashierNameFallback: string;
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const router = useRouter();

  const receiptItems = (order.order_items ?? []).map((item: any) => ({
    name: item.products?.name_i18n?.uz ?? '—',
    quantity: Number(item.quantity),
    price: Number(item.price),
    subtotal: Number(item.price) * Number(item.quantity),
  }));
  const receiptSubtotal = receiptItems.reduce((s: number, i: any) => s + i.subtotal, 0);
  const receiptTotal = Number(order.total_amount);
  const receiptDiscount = Math.max(receiptSubtotal - receiptTotal, 0);
  const receiptPayments = (order.payments ?? []).map((p: any) => ({
    label: paymentMethods.find((pm) => pm.code === p.payment_type)?.display_name ?? p.payment_type,
    code: p.payment_type,
    amount: Number(p.amount),
  }));

  // Sotuvni tahrirlash barcha xodimlarga ochiq — har bir o'zgarish tarixga yoziladi.
  const canEditSale = true;
  const canReturn = ['admin', 'menejer', 'kassir'].includes(userRole);

  return (
    <>
    <SaleDetailMobile
      order={order}
      saleEdits={saleEdits}
      coverImages={coverImages}
      paymentMethods={paymentMethods}
      canEdit={canEditSale}
      canReturn={canReturn && Number(order.total_amount) > 0}
      onPrint={() => setIsReceiptOpen(true)}
    />
    <div className="hidden grid-cols-1 gap-6 md:grid lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="font-data text-2xl font-medium">{order.order_number}</h1>
            <p className="text-sm capitalize text-warm-gray">
              {order.channel} {t('channel_word')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={STATUS_TONE[order.status] ?? 'neutral'}>
              {STATUS_KEY[order.status] ? t(STATUS_KEY[order.status]) : order.status}
            </Badge>
            <Badge tone="neutral">{PAYMENT_KEY[order.payment_status] ? t(PAYMENT_KEY[order.payment_status]) : order.payment_status}</Badge>
            <Button size="sm" variant="secondary" onClick={() => setIsEditOpen(true)}>
              {t('pd_edit')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setIsReceiptOpen(true)}>
              <Printer size={14} className="mr-1.5" />
              {t('print_receipt')}
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('customer_col')}</CardTitle>
          </CardHeader>
          <CardContent>
            {order.customers ? (
              <div className="text-sm">
                <p className="font-medium">{order.customers.full_name}</p>
                <p className="font-data text-warm-gray">{order.customers.phone}</p>
                {order.customers.address && <p className="text-warm-gray">{order.customers.address}</p>}
              </div>
            ) : (
              <p className="text-sm text-warm-gray">{t('customer_not_specified')}</p>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>{t('products_label')}</CardTitle>
          </CardHeader>
          <div className="hidden md:block">
          <TableScroll>
          <table className="w-full text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-2 font-medium">{t('product')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('quantity')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('price_col')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('total')}</th>
              </tr>
            </thead>
            <tbody>
              {order.order_items.map((item: any) => {
                const cover = coverImages[item.product_id];
                return (
                  <tr key={item.id} className="border-b border-ink/5 last:border-0">
                    <td className="px-4 py-2">
                      <Link
                        href={`/products/${item.product_id}/edit`}
                        className="group flex items-center gap-3 hover:text-rose"
                      >
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded border border-ink/10 bg-ink/5">
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cover.url}
                              alt={cover.altText ?? ''}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-warm-gray">
                              <ImageOff size={14} />
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="group-hover:underline">{item.products?.name_i18n?.uz}</p>
                          <p className="font-data text-xs text-warm-gray">{item.products?.sku}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right font-data">{item.quantity}</td>
                    <td className="px-4 py-2 text-right font-data">
                      {formatNumber(Number(item.price))}
                    </td>
                    <td className="px-4 py-2 text-right font-data font-medium">
                      {formatNumber(Number(item.subtotal))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-ink/10 font-medium">
                <td colSpan={3} className="px-4 py-3 text-right">
                  {t('total')}
                </td>
                <td className="px-4 py-3 text-right font-data">
                  {formatNumber(Number(order.total_amount))} {t('som')}
                </td>
              </tr>
            </tfoot>
          </table>
          </TableScroll>
          </div>

          {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mahsulot,
              miqdor va summa bilan qator, oxirida jami. */}
          <ul className="divide-y divide-ink/5 md:hidden">
            {order.order_items.map((item: any) => {
              const cover = coverImages[item.product_id];
              return (
                <li key={item.id}>
                  <Link
                    href={`/products/${item.product_id}/edit`}
                    className="flex items-start gap-3 px-4 py-3 transition-colors active:bg-rose-soft/30"
                  >
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-ink/10 bg-ink/5">
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cover.url} alt={cover.altText ?? ''} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-warm-gray">
                          <ImageOff size={16} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="min-w-0 truncate text-sm font-medium text-ink">{item.products?.name_i18n?.uz}</p>
                      <p className="font-data text-xs text-warm-gray">{item.products?.sku}</p>
                      <div className="mt-1 flex items-center gap-x-3 text-xs text-warm-gray">
                        <span className="font-data">{item.quantity} × {formatNumber(Number(item.price))}</span>
                        <span className="font-data font-medium text-ink">{formatNumber(Number(item.subtotal))}</span>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
            <li className="flex items-center justify-between px-4 py-3 font-medium">
              <span>{t('total')}</span>
              <span className="font-data">{formatNumber(Number(order.total_amount))} {t('som')}</span>
            </li>
          </ul>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('payment_status')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {order.payments.length === 0 && <p className="text-sm text-warm-gray">{t('no_payment')}</p>}
            {order.payments.map((p: any) => (
              <div key={p.id} className="flex justify-between text-sm">
                <span className="capitalize">{p.payment_type}</span>
                <span className="font-data">{formatNumber(Number(p.amount))} {t('som')}</span>
              </div>
            ))}
            {order.refunds.length > 0 && (
              <div className="mt-3 space-y-1 border-t border-ink/10 pt-3">
                <p className="text-xs uppercase tracking-wide text-warm-gray">{t('refunds')}</p>
                {order.refunds.map((r: any) => (
                  <div key={r.id} className="flex justify-between text-sm text-red-700">
                    <span>{r.reason ?? t('refund_word')}</span>
                    <span className="font-data">−{formatNumber(Number(r.amount))} {t('som')}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {saleEdits.length > 0 && (
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>{t('sd_edit_history')}</CardTitle>
            </CardHeader>
            <SaleEditHistory
              edits={saleEdits}
              pmName={(c) => paymentMethods.find((pm) => pm.code === c)?.display_name ?? c}
            />
          </Card>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t('status_history')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {order.order_status_history.map((h: any) => (
                <div key={h.id} className="flex justify-between text-warm-gray">
                  <span className="capitalize">
                    {(h.old_status && STATUS_KEY[h.old_status] ? t(STATUS_KEY[h.old_status]) : h.old_status) ?? '—'} →{' '}
                    {STATUS_KEY[h.new_status] ? t(STATUS_KEY[h.new_status]) : h.new_status}
                  </span>
                  <span className="font-data text-xs">
                    {formatDate(h.changed_at)}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('fulfillment_history')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {order.order_fulfillment_history.map((h: any) => (
                <div key={h.id} className="flex justify-between text-warm-gray">
                  <span className="capitalize">
                    {(h.old_status && FULFILLMENT_KEY[h.old_status] ? t(FULFILLMENT_KEY[h.old_status]) : h.old_status) ?? '—'} →{' '}
                    {FULFILLMENT_KEY[h.new_status] ? t(FULFILLMENT_KEY[h.new_status]) : h.new_status}
                  </span>
                  <span className="font-data text-xs">
                    {formatDate(h.changed_at)}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      <div>
        <OrderActions
          orderId={order.id}
          channel={order.channel}
          status={order.status}
          fulfillmentStatus={order.fulfillment_status}
          paidAmount={Number(order.paid_amount)}
          orderItems={order.order_items}
          userRole={userRole}
          paymentMethods={paymentMethods}
        />
      </div>

    </div>
      {isEditOpen && (
        <EditSaleSheet
          order={order}
          payments={order.payments ?? []}
          paymentMethods={paymentMethods}
          onClose={() => setIsEditOpen(false)}
          onSaved={() => {
            setIsEditOpen(false);
            router.refresh();
          }}
        />
      )}
      {isReceiptOpen && (
        <PosReceipt
          company={company}
          orderNumber={order.order_number}
          createdAt={order.created_at}
          cashierName={order.cashier?.full_name ?? cashierNameFallback}
          customerName={order.customers?.full_name}
          items={receiptItems}
          subtotal={receiptSubtotal}
          discount={receiptDiscount}
          total={receiptTotal}
          payments={receiptPayments}
          onClose={() => setIsReceiptOpen(false)}
        />
      )}
    </>
  );
}
