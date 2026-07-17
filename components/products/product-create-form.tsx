'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createProductAction, createCategoryAction, createBrandAction } from '@/lib/actions/products';
import { createSupplierAction } from '@/lib/actions/suppliers';
import { uploadProductImageAction } from '@/lib/actions/product-images';
import { processImageEnterprise } from '@/lib/utils/image-processing';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, type Option } from './form-fields';
import { QuickAddSelect } from './quick-add-select';

const UNIT_KEYS = ['dona', 'kg', 'litr', 'metr', 'quti', 'flakon'] as const;
const UNIT_LABEL_KEY: Record<(typeof UNIT_KEYS)[number], string> = {
  dona: 'unit_dona',
  kg: 'unit_kg',
  litr: 'unit_litr',
  metr: 'unit_metr',
  quti: 'unit_quti',
  flakon: 'unit_flakon',
};

/** margin% = (sale - cost) / sale * 100 — "sotuvdan qoladigan foiz". */
function marginFromPrices(cost: number, sale: number): number | null {
  if (!Number.isFinite(cost) || !Number.isFinite(sale) || sale <= 0) return null;
  return ((sale - cost) / sale) * 100;
}
/** Teskari: berilgan tannarx va foizdan sotuv narxini hisoblaydi. */
function saleFromMargin(cost: number, marginPercent: number): number | null {
  if (!Number.isFinite(cost) || !Number.isFinite(marginPercent) || marginPercent >= 100) return null;
  return cost / (1 - marginPercent / 100);
}

export function ProductCreateForm({
  categories,
  brands,
  suppliers,
}: {
  categories: Option[];
  brands: Option[];
  suppliers: Option[];
}) {
  const router = useRouter();
  const { t } = useTranslation();

  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [marginInput, setMarginInput] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);

  function handleCostChange(value: string) {
    setCostPrice(value);
    const margin = marginFromPrices(Number(value), Number(salePrice));
    setMarginInput(margin !== null ? margin.toFixed(1) : '');
  }

  function handleSaleChange(value: string) {
    setSalePrice(value);
    const margin = marginFromPrices(Number(costPrice), Number(value));
    setMarginInput(margin !== null ? margin.toFixed(1) : '');
  }

  function handleMarginChange(value: string) {
    setMarginInput(value);
    const sale = saleFromMargin(Number(costPrice), Number(value));
    if (sale !== null) setSalePrice(sale.toFixed(2));
  }

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setErrors({});

    const sku = (formData.get('sku') as string)?.trim();
    const nameUz = (formData.get('nameUz') as string)?.trim();
    const cost = Number(costPrice);
    const sale = Number(salePrice);
    const wholesale = formData.get('wholesalePrice') ? Number(formData.get('wholesalePrice')) : 0;
    const minQuantity = formData.get('minQuantity') ? Number(formData.get('minQuantity')) : undefined;

    const fieldErrors: Record<string, string> = {};
    if (!nameUz || nameUz.length < 2) fieldErrors.nameUz = 'nom kamida 2 belgi bo\'lishi kerak';
    if (!Number.isFinite(cost) || cost < 0) fieldErrors.costPrice = 'tannarxni to\'g\'ri kiriting';
    if (!Number.isFinite(sale) || sale < 0) fieldErrors.salePrice = 'sotuv narxini to\'g\'ri kiriting';
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const product = await createProductAction({
        sku: sku || undefined,
        barcode: (formData.get('barcode') as string) || undefined,
        nameI18n: { uz: nameUz },
        descriptionI18n: { uz: (formData.get('description') as string) || '' },
        categoryId: (formData.get('categoryId') as string) || undefined,
        brandId: (formData.get('brandId') as string) || undefined,
        unit: (formData.get('unit') as string) || 'dona',
        costPrice: cost,
        salePrice: sale,
        wholesalePrice: wholesale,
        isWeighted: formData.get('isWeighted') === 'on',
        hasSerialTracking: formData.get('isMarked') === 'on',
        primarySupplierId: (formData.get('primarySupplierId') as string) || undefined,
        minQuantity,
      });

      if (selectedFiles.length > 0) {
        for (let i = 0; i < selectedFiles.length; i++) {
          setUploadProgress(`${i + 1}/${selectedFiles.length}`);
          const file = selectedFiles[i];
          try {
            if (file.type === 'image/svg+xml') {
              const fd = new FormData();
              fd.set('original', file);
              fd.set('thumbSmall', file);
              fd.set('thumbMedium', file);
              fd.set('thumbLarge', file);
              const buffer = await file.arrayBuffer();
              const hash = await crypto.subtle.digest('SHA-256', buffer);
              const contentHash = Array.from(new Uint8Array(hash))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
              await uploadProductImageAction(product.id, fd, {
                contentHash,
                width: 0,
                height: 0,
                blurDataUrl: '',
              });
            } else {
              const processed = await processImageEnterprise(file, `${Date.now()}-${i}`);
              const fd = new FormData();
              fd.set('original', processed.original);
              fd.set('thumbSmall', processed.thumbSmall);
              fd.set('thumbMedium', processed.thumbMedium);
              fd.set('thumbLarge', processed.thumbLarge);
              await uploadProductImageAction(product.id, fd, {
                contentHash: processed.contentHash,
                width: processed.width,
                height: processed.height,
                blurDataUrl: processed.blurDataUrl,
              });
            }
          } catch {
            // Bitta rasm muvaffaqiyatsiz bo'lsa ham davom etamiz —
            // mahsulot allaqachon yaratilgan, tahrirlash sahifasida
            // qayta urinish mumkin.
          }
        }
      }

      router.push(`/products/${product.id}/edit`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <form action={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="SKU" name="sku" error={errors.sku} hint={t('sku_optional_hint')} />
            <Field label={t('field_barcode')} name="barcode" />
          </div>

          <Field label={t('product_name_simple')} name="nameUz" error={errors.nameUz} required />

          <div className="grid grid-cols-2 gap-4">
            <QuickAddSelect
              label={t('category')}
              name="categoryId"
              options={categories}
              onCreate={async (name) => {
                const c = await createCategoryAction({ name });
                return { id: c.id, name: c.name };
              }}
            />
            <QuickAddSelect
              label={t('brand')}
              name="brandId"
              options={brands}
              onCreate={async (name) => {
                const b = await createBrandAction(name);
                return { id: b.id, name: b.name };
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">{t('unit_of_measure')}</label>
              <select
                name="unit"
                defaultValue="dona"
                className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
              >
                {UNIT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {t(UNIT_LABEL_KEY[key] as any)}
                  </option>
                ))}
              </select>
            </div>
            <QuickAddSelect
              label={t('primary_supplier')}
              name="primarySupplierId"
              options={suppliers}
              onCreate={async (name) => {
                const s = await createSupplierAction({ name });
                return { id: s.id, name: s.name };
              }}
            />
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isWeighted" className="h-4 w-4 accent-rose" />
              {t('is_weighted_label')}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isMarked" className="h-4 w-4 accent-rose" />
              {t('is_marked_label')}
            </label>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-ink">{t('description_field')}</label>
            <textarea
              name="description"
              rows={3}
              className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
            />
          </div>

          {/* ---- NARXLAR: Tannarx → Sotuv narxi → Foiz (ikki tomonlama) → Ulgurji narx ---- */}
          <div className="grid grid-cols-2 gap-4 rounded bg-porcelain p-3">
            <Field
              label={t('field_cost_price')}
              name="costPrice"
              type="number"
              value={costPrice}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleCostChange(e.target.value)}
              error={errors.costPrice}
              required
            />
            <Field
              label={t('field_sale_price')}
              name="salePrice"
              type="number"
              value={salePrice}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleSaleChange(e.target.value)}
              error={errors.salePrice}
              required
            />
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">{t('margin_percent')}</label>
              <div className="relative">
                <input
                  type="number"
                  value={marginInput}
                  onChange={(e) => handleMarginChange(e.target.value)}
                  step="0.1"
                  className="w-full rounded border border-ink/10 bg-white px-3 py-2 pr-7 text-sm font-data outline-none focus:border-rose"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-warm-gray">
                  %
                </span>
              </div>
            </div>
            <Field label={t('wholesale_price_field')} name="wholesalePrice" type="number" hint={t('hint_optional')} />
          </div>

          <Field label={t('field_min_stock')} name="minQuantity" type="number" hint={t('hint_optional')} />

          <div>
            <label className="mb-1 block text-sm font-medium text-ink">{t('images_title')}</label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              multiple
              onChange={(e) => setSelectedFiles(e.target.files ? Array.from(e.target.files) : [])}
              className="w-full text-sm"
            />
            <p className="mt-1 text-xs text-warm-gray">
              {selectedFiles.length > 0 ? `${selectedFiles.length} ${t('selected_files')}` : t('upload_images_hint')}
            </p>
          </div>

          {submitError && (
            <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{submitError}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => router.back()}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? uploadProgress
                  ? `${t('uploading')} ${uploadProgress}`
                  : t('saving')
                : t('create_product_button')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
