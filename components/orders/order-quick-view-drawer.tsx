'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X, ExternalLink, Loader2 } from 'lucide-react';
import { getOrderByIdAction } from '@/lib/actions/orders';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OrderStatusTimeline } from './order-status-timeline';
import { formatNumber, formatDateTime } from '@/lib/utils/format';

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

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function OrderQuickViewDrawer({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [order, setOrder] = useState<Awaited<ReturnType<typeof getOrderByIdAction>> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  const isOpen = !!orderId;
  useFocusTrap(panelRef, isOpen, onClose);

  useEffect(() => {
    if (!orderId) {
      setOrder(null);
      return;
    }
    setIsLoading(true);
    setError(null);
    getOrderByIdAction(orderId)
      .then(setOrder)
      .catch((e) => setError(e instanceof Error ? e.message : t('error_occurred')))
      .finally(() => setIsLoading(false));
    // `t` ataylab qo'shilmadi: uni qo'shish tilni almashtirganda
    // buyurtmani QAYTA yuklashga majburlaydi (keraksiz so'rov).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  if (!orderId) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink/40 animate-fade-in" onClick={onClose} aria-hidden="true" />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('order_details')}
        className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface p-6 shadow-xl animate-slide-up"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <h2 className="font-display text-[18px] font-bold text-ink">{t('order_details')}</h2>
          <button
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-ink/5"
          >
            <X size={18} />
          </button>
        </div>

        {isLoading && (
          <div className="flex h-40 items-center justify-center text-warm-gray">
            <Loader2 size={20} className="animate-spin" />
          </div>
        )}

        {error && <p className="text-sm text-danger">{error}</p>}

        {order && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between">
                <p className="font-data text-lg text-rose">{order.order_number}</p>
                <Badge tone={STATUS_TONE[order.status] ?? 'neutral'}>
                  {STATUS_KEY[order.status] ? t(STATUS_KEY[order.status]) : order.status}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-warm-gray">
                {(order as any).customers?.full_name ?? t('no_customer')} ·{' '}
                {formatDateTime(order.created_at)}
              </p>
            </div>

            <div className="rounded-lg border border-ink/10 p-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-warm-gray">{t('products_label')}</p>
              <ul className="space-y-1.5 text-sm">
                {(order as any).order_items?.map((item: any) => (
                  <li key={item.id} className="flex justify-between">
                    <span className="truncate">{item.products?.name_i18n?.uz ?? item.products?.sku}</span>
                    <span className="font-data text-warm-gray">
                      {item.quantity} × {formatNumber(Number(item.price))}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex justify-between border-t border-ink/10 pt-2 text-sm font-medium">
                <span>{t('pos_total')}</span>
                <span className="font-data">{formatNumber(Number(order.total_amount))} {t('som')}</span>
              </div>
            </div>

            <div>
              <p className="mb-3 text-xs font-medium uppercase tracking-wide text-warm-gray">{t('order_history')}</p>
              <OrderStatusTimeline
                statusHistory={(order as any).order_status_history ?? []}
                fulfillmentHistory={(order as any).order_fulfillment_history ?? []}
              />
            </div>

            <div className="border-t border-ink/10 pt-4">
              <Link href={`/orders/${order.id}`}>
                <Button className="w-full">
                  <ExternalLink size={15} className="mr-1.5" />
                  {t('full_page_actions')}
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
