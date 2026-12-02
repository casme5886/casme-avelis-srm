'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import {
  updateProductBasicInfoAction,
  archiveProductAction,
  requestPriceChangeAction,
  adminSetPriceAction,
  createCategoryAction,
  createBrandAction,
} from '@/lib/actions/products';
import { createSupplierAction } from '@/lib/actions/suppliers';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Field, type Option } from './form-fields';
import { QuickAddSelect } from './quick-add-select';
import type { UserRole } from '@/lib/auth/get-current-user';
import { formatNumber } from '@/lib/utils/format';

const basicInfoSchema = z.object({
  nameUz: z.string().min(2, 'v_title_min2'),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  costPrice: z.coerce.number().min(0).optional(),
  minQuantity: z.coerce.number().min(0).optional(),
  unit: z.string().optional(),
  wholesalePrice: z.coerce.number().min(0).optional(),
  primarySupplierId: z.string().optional(),
  description: z.string().optional(),
});

type Product = {
  id: string;
  sku: string;
  name_i18n: { uz: string };
  description_i18n: { uz?: string } | null;
  cost_price: number;
  sale_price: number;
  is_active: boolean;
  unit: string | null;
  is_weighted: boolean | null;
  free_price?: boolean | null;
  has_serial_tracking: boolean | null;
  wholesale_price: number | null;
  primary_supplier_id: string | null;
  categories: { id: string; name: string } | null;
  brands: { id: string; name: string } | null;
};

const UNIT_KEYS = ['dona', 'kg', 'litr', 'metr', 'quti', 'flakon'] as const;
const UNIT_LABEL_KEY: Record<(typeof UNIT_KEYS)[number], string> = {
  dona: 'unit_dona',
  kg: 'unit_kg',
  litr: 'unit_litr',
  metr: 'unit_metr',
  quti: 'unit_quti',
  flakon: 'unit_flakon',
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function ProductEditForm({
  product,
  categories,
  brands,
  suppliers,
  currentUserRole,
}: {
  product: Product;
  categories: Option[];
  brands: Option[];
  suppliers: Option[];
  currentUserRole: UserRole;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();
  const canManage = currentUserRole === 'admin' || currentUserRole === 'menejer';
  const isAdmin = currentUserRole === 'admin';

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleBasicInfoSubmit(formData: FormData) {
    setSubmitError(null);
    setSuccessMsg(null);
    setErrors({});

    const raw = {
      nameUz: formData.get('nameUz') as string,
      categoryId: (formData.get('categoryId') as string) || undefined,
      brandId: (formData.get('brandId') as string) || undefined,
      costPrice: formData.has('costPrice') ? formData.get('costPrice') : undefined,
      minQuantity: formData.get('minQuantity') || undefined,
      unit: (formData.get('unit') as string) || undefined,
      wholesalePrice: formData.get('wholesalePrice') || undefined,
      primarySupplierId: (formData.get('primarySupplierId') as string) || undefined,
      description: (formData.get('description') as string) || undefined,
    };

    const parsed = basicInfoSchema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => {
        fieldErrors[e.path[0] as string] = t(e.message as TranslationKey);
      });
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await updateProductBasicInfoAction({
        productId: product.id,
        nameI18n: { uz: parsed.data.nameUz },
        categoryId: parsed.data.categoryId ?? null,
        brandId: parsed.data.brandId ?? null,
        costPrice: parsed.data.costPrice,
        minQuantity: parsed.data.minQuantity,
        unit: parsed.data.unit,
        isWeighted: formData.get('isWeighted') === 'on',
        freePrice: formData.get('freePrice') === 'on',
        hasSerialTracking: formData.get('isMarked') === 'on',
        wholesalePrice: parsed.data.wholesalePrice,
        primarySupplierId: parsed.data.primarySupplierId ?? null,
        descriptionI18n: { uz: parsed.data.description ?? '' },
      });
      setSuccessMsg(t('saved'));
      router.refresh();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleArchive() {
    if (!await confirmDialog(t('archive_confirm_named').replace('{name}', product.name_i18n.uz))) return;
    setIsSubmitting(true);
    try {
      await archiveProductAction(product.id);
      router.push('/products');
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('archive_error'));
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('basic_info')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={handleBasicInfoSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="SKU" name="sku" defaultValue={product.sku} disabled />
              <Field
                label={t('product_name_field')}
                name="nameUz"
                defaultValue={product.name_i18n.uz}
                error={errors.nameUz}
                required
                disabled={!canManage}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <QuickAddSelect
                label={t('category')}
                name="categoryId"
                options={categories}
                defaultValue={product.categories?.id}
                onCreate={async (name) => {
                  const c = await createCategoryAction({ name });
                  return { id: c.id, name: c.name };
                }}
              />
              <QuickAddSelect
                label={t('brand')}
                name="brandId"
                options={brands}
                defaultValue={product.brands?.id}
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
                  defaultValue={product.unit ?? 'dona'}
                  disabled={!canManage}
                  className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose disabled:bg-ink/5 disabled:text-warm-gray"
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
                defaultValue={product.primary_supplier_id ?? undefined}
                onCreate={async (name) => {
                  const s = await createSupplierAction({ name });
                  return { id: s.id, name: s.name };
                }}
              />
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="isWeighted"
                  defaultChecked={product.is_weighted ?? false}
                  disabled={!canManage}
                  className="h-4 w-4 accent-rose"
                />
                {t('is_weighted_label')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="freePrice"
                  defaultChecked={product.free_price ?? false}
                  disabled={!canManage}
                  className="h-4 w-4 accent-rose"
                />
                {t('free_price_label')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="isMarked"
                  defaultChecked={product.has_serial_tracking ?? false}
                  disabled={!canManage}
                  className="h-4 w-4 accent-rose"
                />
                {t('is_marked_label')}
              </label>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink">{t('description_field')}</label>
              <textarea
                name="description"
                rows={3}
                defaultValue={product.description_i18n?.uz ?? ''}
                disabled={!canManage}
                className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose disabled:bg-ink/5 disabled:text-warm-gray"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 rounded bg-porcelain p-3">
{canSeeCost && (<Field
                label={t('field_cost_price')}
                name="costPrice"
                type="number"
                defaultValue={product.cost_price}
                error={errors.costPrice}
                disabled={!canManage}
              />)}
              <Field
                label={t('wholesale_price_field')}
                name="wholesalePrice"
                type="number"
                defaultValue={product.wholesale_price ?? undefined}
                hint={t('hint_optional')}
                disabled={!canManage}
              />
              {canSeeCost && (
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">{t('margin_percent')}</label>
                <div className="rounded border border-ink/10 bg-ink/5 px-3 py-2 text-sm font-data text-warm-gray">
                  {product.sale_price > 0
                    ? `${(((product.sale_price - product.cost_price) / product.sale_price) * 100).toFixed(1)}%`
                    : '—'}
                </div>
              </div>
              )}
              <Field
                label={t('field_min_stock')}
                name="minQuantity"
                type="number"
                error={errors.minQuantity}
                hint={t('min_stock_hint')}
                disabled={!canManage}
              />
            </div>

            {submitError && <p className="text-sm text-red-700">{submitError}</p>}
            {successMsg && <p className="text-sm text-sage">{successMsg}</p>}

            {canManage && (
              <div className="flex justify-end gap-2 pt-2">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? t('saving') : t('save')}
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* NARX — ALOHIDA BO'LIM, chunki DB darajasida to'g'ridan-to'g'ri
          o'zgartirilishi taqiqlangan (guard_direct_price_change trigger).
          Menejer — so'rov yuboradi; Admin — bevosita o'zgartirishi mumkin. */}
      <PriceSection product={product} role={currentUserRole} />

      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>{t('danger_zone')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-warm-gray">{t('archive_product_desc')}</p>
            <Button variant="danger" size="sm" onClick={handleArchive} disabled={isSubmitting}>
              {t('archive_product_button')}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function PriceSection({ product, role }: { product: Product; role: UserRole }) {
  const router = useRouter();
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];
  const [newPrice, setNewPrice] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canRequestPrice = role === 'admin' || role === 'menejer';
  const isAdmin = role === 'admin';

  async function handleSubmit() {
    setError(null);
    setSuccess(null);
    const price = Number(newPrice);
    if (!Number.isFinite(price) || price < 0) {
      setError(t('price_invalid'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (isAdmin) {
        await adminSetPriceAction({ productId: product.id, newPrice: price, reason: reason || undefined });
        setSuccess(t('price_changed'));
      } else {
        await requestPriceChangeAction({ productId: product.id, newPrice: price, reason });
        setSuccess(t('price_request_sent'));
      }
      setNewPrice('');
      setReason('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>{t('sale_price')}</CardTitle>
        <Badge tone="accent" className="font-data text-base">
          {formatNumber(Number(product.sale_price))} {t('som')}
        </Badge>
      </CardHeader>
      <CardContent>
        {!canRequestPrice ? (
          <p className="text-sm text-warm-gray">{t('price_admin_only')}</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-warm-gray">
              {isAdmin ? t('price_admin_direct') : t('price_needs_approval')}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="0.01"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder={t('new_price_placeholder')}
                className="rounded border border-ink/10 px-3 py-2 text-sm font-data outline-none focus:border-rose"
              />
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('reason')}
                className="rounded border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
              />
            </div>
            {error && <p className="text-sm text-red-700">{error}</p>}
            {success && <p className="text-sm text-sage">{success}</p>}
            <Button size="sm" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting
                ? t('submitting')
                : isAdmin
                  ? t('change_price_button')
                  : t('submit_for_approval_button')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
