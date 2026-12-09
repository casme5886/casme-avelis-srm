'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { findOrderForReturnAction } from '@/lib/actions/operations';
import { processReturnAction } from '@/lib/actions/warehouse';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { isStaleVersionError } from '@/components/version-watcher';
import { Card, CardContent } from '@/components/ui/card';

const returnSchema = z.object({
  quantity: z.coerce.number().positive('v_qty_pos'),
  reason: z.string().min(3, 'v_reason_min3'),
  refundAmount: z.coerce.number().min(0).default(0),
});

type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  already_returned: number;
  products: { sku: string; name_i18n: { uz: string } };
};

type Order = {
  id: string;
  order_number: string;
  channel: string;
  order_items: OrderItem[];
};

export function ReturnCreateForm({ initialOrderNumber }: { initialOrderNumber?: string } = {}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber ?? '');
  const [order, setOrder] = useState<Order | null>(null);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [isResellable, setIsResellable] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSearch() {
    setSearchError(null);
    setOrder(null);
    setSelectedItemId('');
    if (!orderNumber.trim()) return;

    setIsSearching(true);
    try {
      const result = await findOrderForReturnAction(orderNumber.trim());
      if (!result) {
        setSearchError(t('order_not_found_by_number'));
      } else {
        setOrder(result as Order);
        setSelectedItemId(result.order_items[0]?.id ?? '');
      }
    } catch (e) {
      setSearchError(e instanceof Error ? e.message : t('search_error'));
    } finally {
      setIsSearching(false);
    }
  }

  // Savdolar bo'limidagi «Qaytarish»dan kelganda — sotuv avtomatik topiladi.
  useEffect(() => {
    if (initialOrderNumber) void handleSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setFormErrors({});

    if (!selectedItemId) {
      setSubmitError(t('no_product_selected'));
      return;
    }

    const raw = {
      quantity: formData.get('quantity'),
      reason: formData.get('reason'),
      refundAmount: formData.get('refundAmount') || 0,
    };

    const parsed = returnSchema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => (fieldErrors[e.path[0] as string] = t(e.message as TranslationKey)));
      setFormErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await processReturnAction({
        orderItemId: selectedItemId,
        quantity: parsed.data.quantity,
        reason: parsed.data.reason,
        isResellable,
        refundAmount: parsed.data.refundAmount,
      });
      router.push(`/returns/${result}`);
    } catch (e) {
      if (isStaleVersionError(e)) {
        setSubmitError(t('app_updated_reload'));
        setTimeout(() => window.location.reload(), 1200);
        return;
      }
      setSubmitError(e instanceof Error ? e.message : t('return_register_error'));
    } finally {
      setIsSubmitting(false);
    }
  }

  const selectedItem = order?.order_items.find((i) => i.id === selectedItemId);
  const maxReturnable = selectedItem
    ? selectedItem.quantity - selectedItem.already_returned
    : undefined;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 pt-6">
          <label className="block text-sm font-medium text-ink">{t('return_step1')}</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder={`${t('eg_prefix')} POS-000123`}
              className="flex-1 rounded border border-ink/10 px-3 py-2 text-sm font-data outline-none focus:border-rose"
            />
            <Button variant="secondary" onClick={handleSearch} disabled={isSearching}>
              {isSearching ? t('searching') : t('search')}
            </Button>
          </div>
          {searchError && <p className="text-sm text-red-700">{searchError}</p>}
        </CardContent>
      </Card>

      {order && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <p className="text-sm text-warm-gray">
              Order <span className="font-data text-ink">{order.order_number}</span> —{' '}
              <span className="capitalize">{order.channel}</span>
            </p>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink">{t('return_step2')}</label>
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                className="w-full rounded border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
              >
                {order.order_items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.products.name_i18n.uz} — {t('sold_label')}: {item.quantity}, {t('returnable_label')}:{' '}
                    {item.quantity - item.already_returned}
                  </option>
                ))}
              </select>
            </div>

            <form action={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink">
                    {t('quantity')} {maxReturnable !== undefined && `(${t('max_short')} ${maxReturnable})`}
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    min={1}
                    max={maxReturnable}
                    className="w-full rounded border border-ink/10 px-3 py-2 text-sm font-data outline-none focus:border-rose"
                  />
                  {formErrors.quantity && (
                    <p className="mt-1 text-xs text-red-700">{formErrors.quantity}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink">{t('refund_amount')}</label>
                  <input
                    type="number"
                    name="refundAmount"
                    min={0}
                    className="w-full rounded border border-ink/10 px-3 py-2 text-sm font-data outline-none focus:border-rose"
                  />
                  <p className="mt-1 text-xs text-warm-gray">{t('refund_zero_hint')}</p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-ink">{t('reason')}</label>
                <input
                  type="text"
                  name="reason"
                  placeholder={t('reason_placeholder')}
                  className="w-full rounded border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
                />
                {formErrors.reason && <p className="mt-1 text-xs text-red-700">{formErrors.reason}</p>}
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isResellable}
                  onChange={(e) => setIsResellable(e.target.checked)}
                />
                {t('resellable_checkbox')}
              </label>

              {submitError && <p className="text-sm text-red-700">{submitError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => router.back()}>
                  {t('cancel')}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? t('registering') : t('register_return_button')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
