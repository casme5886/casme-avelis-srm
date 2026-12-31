'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  cancelOrderAction,
  refundOrderAction,
  updateFulfillmentStatusAction,
} from '@/lib/actions/orders';
import { processReturnAction } from '@/lib/actions/warehouse';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { UserRole } from '@/lib/auth/get-current-user';

const FULFILLMENT_SEQUENCE = ['pending', 'picking', 'packed', 'shipped', 'delivered'] as const;
const FULFILLMENT_KEY: Record<string, TranslationKey> = {
  pending: 'status_pending',
  picking: 'status_picking',
  packed: 'status_packed',
  shipped: 'status_shipped',
  delivered: 'status_delivered',
};

type OrderItem = { id: string; product_id: string; quantity: number; products: { name_i18n: { uz: string } } };

export function OrderActions({
  orderId,
  channel,
  status,
  fulfillmentStatus,
  paidAmount,
  orderItems,
  userRole,
  paymentMethods,
}: {
  orderId: string;
  channel: 'offline' | 'api';
  status: string;
  fulfillmentStatus: string;
  paidAmount: number;
  orderItems: OrderItem[];
  userRole: UserRole;
  paymentMethods: { code: string; display_name: string }[];
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const canCancel =
    status !== 'completed' &&
    status !== 'cancelled' &&
    (userRole === 'admin' ||
      userRole === 'menejer' ||
      (userRole === 'kassir' && channel === 'offline') ||
      (userRole === 'operator' && channel !== 'offline'));

  const canAdvanceFulfillment =
    ['admin', 'menejer', 'omborchi', 'operator'].includes(userRole) && status !== 'cancelled';

  const canRefund = paidAmount > 0 && ['admin', 'menejer', 'kassir'].includes(userRole);
  const canReturn = ['admin', 'menejer', 'kassir'].includes(userRole);

  const currentIndex = FULFILLMENT_SEQUENCE.indexOf(fulfillmentStatus as any);
  const nextStatus = currentIndex >= 0 ? FULFILLMENT_SEQUENCE[currentIndex + 1] : undefined;
  const operatorCanAdvance =
    userRole !== 'operator' || (nextStatus && ['picking', 'packed'].includes(nextStatus));

  async function handleAdvanceFulfillment() {
    if (!nextStatus) return;
    setError(null);
    setIsPending(true);
    try {
      await updateFulfillmentStatusAction({ orderId, newStatus: nextStatus });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  async function handleCancel() {
    if (!await confirmDialog(t('confirm_cancel_order'))) return;
    setError(null);
    setIsPending(true);
    try {
      await cancelOrderAction(orderId);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('actions')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-red-700">{error}</p>}

        {canAdvanceFulfillment && nextStatus && operatorCanAdvance && (
          <div>
            <p className="mb-2 text-sm text-warm-gray">{t('delivery_process')}</p>
            <Button size="sm" onClick={handleAdvanceFulfillment} disabled={isPending}>
              → {t('move_to')} {t(FULFILLMENT_KEY[nextStatus])}
            </Button>
          </div>
        )}

        {canCancel && (
          <div>
            <Button size="sm" variant="secondary" onClick={handleCancel} disabled={isPending}>
              {t('cancel_order_button')}
            </Button>
          </div>
        )}

        {canRefund && <RefundForm orderId={orderId} maxAmount={paidAmount} paymentMethods={paymentMethods} />}
        {canReturn && <ReturnForm orderItems={orderItems} />}
      </CardContent>
    </Card>
  );
}

function RefundForm({
  orderId,
  maxAmount,
  paymentMethods,
}: {
  orderId: string;
  maxAmount: number;
  paymentMethods: { code: string; display_name: string }[];
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [amount, setAmount] = useState('');
  const [paymentType, setPaymentType] = useState(paymentMethods[0]?.code ?? 'naqd');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    setError(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > maxAmount) {
      setError(t('amount_range_error').replace('{max}', String(maxAmount)));
      return;
    }

    setIsPending(true);
    try {
      await refundOrderAction({ orderId, amount: amt, paymentType, reason: reason || undefined });
      setAmount('');
      setReason('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('refund_error'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="border-t border-ink/10 pt-4">
      <p className="mb-2 text-sm font-medium">{t('refund_title')}</p>
      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={`${t('amount_max')} ${maxAmount})`}
          className="rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        />
        <select
          value={paymentType}
          onChange={(e) => setPaymentType(e.target.value)}
          className="rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        >
          {paymentMethods.map((pm) => (
            <option key={pm.code} value={pm.code}>
              {pm.display_name}
            </option>
          ))}
        </select>
      </div>
      <input
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t('reason_optional')}
        className="mt-2 w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
      />
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      <Button size="sm" variant="secondary" className="mt-2" onClick={handleSubmit} disabled={isPending}>
        {t('refund_button')}
      </Button>
    </div>
  );
}

function ReturnForm({ orderItems }: { orderItems: OrderItem[] }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [orderItemId, setOrderItemId] = useState(orderItems[0]?.id ?? '');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [isResellable, setIsResellable] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    setError(null);
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError(t('quantity_invalid'));
      return;
    }
    if (!reason.trim()) {
      setError(t('reason_required'));
      return;
    }

    setIsPending(true);
    try {
      await processReturnAction({
        orderItemId,
        quantity: qty,
        reason,
        isResellable,
        refundAmount: 0,
      });
      setQuantity('1');
      setReason('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  if (orderItems.length === 0) return null;

  return (
    <div className="border-t border-ink/10 pt-4">
      <p className="mb-2 text-sm font-medium">{t('return_product_title')}</p>
      <select
        value={orderItemId}
        onChange={(e) => setOrderItemId(e.target.value)}
        className="mb-2 w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
      >
        {orderItems.map((item) => (
          <option key={item.id} value={item.id}>
            {item.products.name_i18n.uz} ({t('sold_word')}: {item.quantity})
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          min={1}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isResellable}
            onChange={(e) => setIsResellable(e.target.checked)}
          />
          {t('resellable_checkbox_short')}
        </label>
      </div>
      <input
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t('reason')}
        className="mt-2 w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
      />
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      <Button size="sm" variant="secondary" className="mt-2" onClick={handleSubmit} disabled={isPending}>
        {t('register_return_button')}
      </Button>
    </div>
  );
}
