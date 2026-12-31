'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { findProductBySkuAction } from '@/lib/actions/products';
import { processDefectAction } from '@/lib/actions/warehouse';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const defectSchema = z.object({
  quantity: z.coerce.number().positive('v_qty_pos'),
  reason: z.string().min(3, 'v_reason_min3'),
});

type Product = { id: string; sku: string; name_i18n: { uz: string }; cost_price: number };
type Warehouse = { id: string; name: string };

export function DefectCreateForm({ warehouses }: { warehouses: Warehouse[] }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [sku, setSku] = useState('');
  const [product, setProduct] = useState<Product | null>(null);
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSearch() {
    setSearchError(null);
    setProduct(null);
    if (!sku.trim()) return;

    setIsSearching(true);
    try {
      const found = await findProductBySkuAction(sku.trim());
      if (!found) {
        setSearchError(t('product_not_found_by_sku'));
      } else {
        setProduct(found);
      }
    } catch (e) {
      setSearchError(e instanceof Error ? e.message : t('search_error'));
    } finally {
      setIsSearching(false);
    }
  }

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setFormErrors({});

    if (!product || !warehouseId) {
      setSubmitError(t('product_warehouse_required'));
      return;
    }

    const parsed = defectSchema.safeParse({
      quantity: formData.get('quantity'),
      reason: formData.get('reason'),
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => (fieldErrors[e.path[0] as string] = t(e.message as TranslationKey)));
      setFormErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const defectId = await processDefectAction({
        productId: product.id,
        warehouseId,
        quantity: parsed.data.quantity,
        reason: parsed.data.reason,
      });
      router.push(`/defects/${defectId}`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('defect_write_error'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 pt-6">
          <label className="block text-sm font-medium text-ink">{t('defect_step1')}</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder={`${t('eg_prefix')} CR-001`}
              className="flex-1 rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
            <Button variant="secondary" onClick={handleSearch} disabled={isSearching}>
              {isSearching ? t('searching') : t('search')}
            </Button>
          </div>
          {searchError && <p className="text-sm text-red-700">{searchError}</p>}
        </CardContent>
      </Card>

      {product && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <p className="text-sm">
              <span className="font-medium">{product.name_i18n.uz}</span>{' '}
              <span className="font-data text-warm-gray">({product.sku})</span>
            </p>

            <form action={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('warehouse')}</label>
                <select
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('quantity')}</label>
                <input
                  type="number"
                  name="quantity"
                  min={1}
                  className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                />
                {formErrors.quantity && (
                  <p className="mt-1 text-xs text-red-700">{formErrors.quantity}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('reason')}</label>
                <input
                  type="text"
                  name="reason"
                  placeholder={t('defect_reason_ph')}
                  className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                />
                {formErrors.reason && <p className="mt-1 text-xs text-red-700">{formErrors.reason}</p>}
              </div>

              <p className="rounded bg-amber-soft px-3 py-2 text-xs text-amber">
                {t('defect_stock_warning')}
              </p>

              {submitError && <p className="text-sm text-red-700">{submitError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => router.back()}>
                  {t('cancel')}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? t('writing') : t('register_defect_button')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
