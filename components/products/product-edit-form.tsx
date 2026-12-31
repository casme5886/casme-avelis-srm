'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, BadgeCheck, Barcode as BarcodeIcon, PackageMinus, PackagePlus, Scale, Tag, Wand2 } from 'lucide-react';
import {
  updateProductBasicInfoAction,
  archiveProductAction,
  requestPriceChangeAction,
  adminSetPriceAction,
  createCategoryAction,
  createBrandAction,
  findProductByBarcodeAction,
  generateBarcodeAction,
} from '@/lib/actions/products';
import { createSupplierAction } from '@/lib/actions/suppliers';
import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Field, type Option } from './form-fields';
import { QuickAddSelect } from './quick-add-select';
import { taxonomyManage } from '@/lib/taxonomy-manage';
import { BarcodeScannerModal } from './barcode-scanner-modal';
import { ProductImageGallery } from './product-image-gallery';
import { QuickReceiveSheet } from './quick-receive-sheet';
import { WriteOffSheet } from './write-off-sheet';
import { ExtraBarcodesInput } from './extra-barcodes-input';
import { INPUT_CLASS, PriceField, UNIT_KEYS, UNIT_LABEL_KEY, marginFromPrices, saleFromMargin } from './product-create-form';
import type { UserRole } from '@/lib/auth/get-current-user';
import { formatNumber } from '@/lib/utils/format';

type Product = {
  id: string;
  sku: string;
  barcode?: string | null;
  extra_barcodes?: string[] | null;
  name_i18n: { uz: string };
  description_i18n: { uz?: string } | null;
  cost_price: number;
  sale_price: number;
  is_active: boolean;
  unit: string | null;
  is_weighted: boolean | null;
  is_original?: boolean | null;
  free_price?: boolean | null;
  has_serial_tracking: boolean | null;
  wholesale_price: number | null;
  primary_supplier_id: string | null;
  categories: { id: string; name: string } | null;
  brands: { id: string; name: string } | null;
};

const num = (v: unknown) => (v == null || v === '' ? '' : String(Number(v)));
const CHIP =
  'flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors peer-checked:border-rose peer-checked:bg-rose-soft peer-checked:text-rose peer-focus-visible:ring-4 peer-focus-visible:ring-rose-soft/40 peer-disabled:opacity-60';

/**
 * Mahsulotni tahrirlash — yaratish formasi bilan bir xil tuzilma:
 * Rasmlar → Asosiy (nom, SKU, shtrix-kod) → Qoldiq → Narxlar → Tasniflash.
 */
export function ProductEditForm({
  product,
  categories,
  brands,
  suppliers,
  currentUserRole,
  images,
  stock,
  minQuantity,
  warehouses,
  canReceive,
  variants = [],
  originalEnabled = false,
}: {
  product: Product;
  categories: Option[];
  brands: Option[];
  suppliers: Option[];
  currentUserRole: UserRole;
  images: any[];
  stock: { store: string; total: number }[];
  minQuantity: number | null;
  warehouses: { id: string; name: string }[];
  canReceive: boolean;
  /** Variantli mahsulot: kirim har bir variantga alohida */
  variants?: { id: string; label: string; sku: string; stock: number }[];
  originalEnabled?: boolean;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canSeeCost, isOwner, canWriteOff } = usePerms();
  const canManage = currentUserRole === 'admin' || currentUserRole === 'menejer';
  // Narxni bevosita o'zgartirish va arxivlash — faqat bosh administrator; qolganlar narxni so'rov orqali o'zgartiradi
  const isAdmin = currentUserRole === 'admin' && !!isOwner;

  const [costPrice, setCostPrice] = useState(num(product.cost_price));
  const [salePrice, setSalePrice] = useState(num(product.sale_price));
  const [wholesalePrice, setWholesalePrice] = useState(num(product.wholesale_price));
  const [marginInput, setMarginInput] = useState(() => {
    const m = marginFromPrices(Number(product.cost_price), Number(product.sale_price));
    return m !== null ? m.toFixed(1) : '';
  });
  const [barcode, setBarcode] = useState(product.barcode ?? '');
  const [extraBarcodes, setExtraBarcodes] = useState<string[]>(product.extra_barcodes ?? []);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isGeneratingBarcode, setIsGeneratingBarcode] = useState(false);
  const [duplicateProduct, setDuplicateProduct] = useState<{ id: string; name: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [writeOffOpen, setWriteOffOpen] = useState(false);

  // Kirim/tannarx o'zgarganda (router.refresh) — maydonlar yangi qiymatni ko'rsatsin
  useEffect(() => {
    setCostPrice(num(product.cost_price));
    setSalePrice(num(product.sale_price));
    const m = marginFromPrices(Number(product.cost_price), Number(product.sale_price));
    setMarginInput(m !== null ? m.toFixed(1) : '');
  }, [product.cost_price, product.sale_price]);

  useEffect(() => {
    const trimmed = barcode.trim();
    if (!trimmed || trimmed === (product.barcode ?? '')) {
      setDuplicateProduct(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const existing = await findProductByBarcodeAction(trimmed);
        if (!cancelled) setDuplicateProduct(existing && existing.id !== product.id ? { id: existing.id, name: existing.name_i18n?.uz || existing.sku } : null);
      } catch {
        /* maslahat xarakterida */
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [barcode, product.barcode, product.id]);

  function handleCostChange(value: string) {
    setCostPrice(value);
    const m = marginFromPrices(Number(value), Number(salePrice));
    setMarginInput(m !== null ? m.toFixed(1) : '');
  }
  function handleSaleChange(value: string) {
    setSalePrice(value);
    const m = marginFromPrices(Number(costPrice), Number(value));
    setMarginInput(m !== null ? m.toFixed(1) : '');
  }
  function handleMarginChange(value: string) {
    setMarginInput(value);
    const sale = saleFromMargin(Number(costPrice), Number(value));
    if (sale !== null) setSalePrice(String(Math.round(sale)));
  }

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    const nameUz = ((formData.get('nameUz') as string) ?? '').trim();
    const fe: Record<string, string> = {};
    if (nameUz.length < 2) fe.nameUz = t('v_title_min2');
    const cost = Number(costPrice || 0);
    const sale = Number(salePrice || 0);
    if (canSeeCost && (!Number.isFinite(cost) || cost < 0)) fe.costPrice = t('v_cost_bad');
    if (isAdmin && (!Number.isFinite(sale) || sale < 0)) fe.salePrice = t('v_sale_bad');
    const minRaw = (formData.get('minQuantity') as string) ?? '';
    const minQ = minRaw.trim() === '' ? undefined : Number(minRaw);
    if (minQ !== undefined && (!Number.isFinite(minQ) || minQ < 0)) fe.minQuantity = t('quantity_invalid');
    setErrors(fe);
    if (Object.keys(fe).length) return;

    setIsSubmitting(true);
    try {
      await updateProductBasicInfoAction({
        productId: product.id,
        nameI18n: { uz: nameUz },
        barcode: barcode.trim() || null,
        extraBarcodes,
        categoryId: (formData.get('categoryId') as string) || null,
        brandId: (formData.get('brandId') as string) || null,
        costPrice: canSeeCost ? cost : undefined,
        minQuantity: minQ,
        unit: (formData.get('unit') as string) || undefined,
        isWeighted: formData.get('isWeighted') === 'on',
        ...(originalEnabled ? { isOriginal: formData.get('isOriginal') === 'on' } : {}),
        freePrice: formData.get('freePrice') === 'on',
        hasSerialTracking: formData.get('isMarked') === 'on',
        wholesalePrice: wholesalePrice === '' ? undefined : Number(wholesalePrice),
        primarySupplierId: (formData.get('primarySupplierId') as string) || null,
        descriptionI18n: { uz: (formData.get('description') as string) || '' },
      });
      if (isAdmin && sale !== Number(product.sale_price)) {
        await adminSetPriceAction({ productId: product.id, newPrice: sale });
      }
      showToast(t('saved'), 'success');
      // Saqlangach mahsulot sahifasiga qaytamiz (Billz'dagidek) — keyin "‹" bir marta bosilsa katalogga chiqadi.
      if (window.history.length > 1) {
        router.back();
        setTimeout(() => router.refresh(), 150);
      } else {
        router.replace(`/products/${product.id}`);
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleArchive() {
    if (!(await confirmDialog(t('archive_confirm_named').replace('{name}', product.name_i18n.uz)))) return;
    setIsSubmitting(true);
    try {
      await archiveProductAction(product.id);
      router.push('/products');
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('archive_error'));
      setIsSubmitting(false);
    }
  }

  const hasVariants = variants.length > 0;
  const totalStock = hasVariants ? variants.reduce((a, v) => a + v.stock, 0) : stock.reduce((a, s) => a + s.total, 0);
  const sectionTitle = 'text-xs font-semibold uppercase tracking-wider text-warm-gray';

  return (
    <div className="space-y-6">
      <Card className="rounded-2xl">
        <CardContent className="p-5 sm:p-6">
          <form id="product-edit-form" action={handleSubmit} className="space-y-8">
            {/* ---- RASMLAR ---- */}
            <section className="space-y-3">
              <h2 className={sectionTitle}>{t('images_title')}</h2>
              <ProductImageGallery productId={product.id} initialImages={images} />
            </section>

            <div className="h-px bg-ink/10" />

            {/* ---- ASOSIY MA'LUMOTLAR ---- */}
            <section className="space-y-4">
              <h2 className={sectionTitle}>{t('section_basic_info')}</h2>
              <Field
                label={t('product_name_simple')}
                name="nameUz"
                defaultValue={product.name_i18n.uz}
                error={errors.nameUz}
                required
                disabled={!canManage}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[14px] font-medium text-ink">SKU</label>
                  <input value={product.sku} disabled className={`${INPUT_CLASS} bg-ink/5 font-data text-warm-gray`} />
                </div>
                <div>
                  <label htmlFor="barcode" className="mb-1.5 block text-[14px] font-medium text-ink">
                    {t('field_barcode')}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="barcode"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      disabled={!canManage}
                      className={`${INPUT_CLASS} font-data`}
                    />
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsScannerOpen(true)}
                          aria-label={t('pos_scan_button')}
                          title={t('pos_scan_button')}
                          className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-ink/10 bg-surface text-ink transition-colors hover:border-rose hover:bg-rose-soft hover:text-rose"
                        >
                          <BarcodeIcon size={16} />
                        </button>
                        <button
                          type="button"
                          disabled={isGeneratingBarcode}
                          onClick={async () => {
                            setIsGeneratingBarcode(true);
                            try {
                              setBarcode(await generateBarcodeAction());
                            } catch (e) {
                              showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
                            } finally {
                              setIsGeneratingBarcode(false);
                            }
                          }}
                          aria-label={t('barcode_auto')}
                          title={t('barcode_auto')}
                          className="flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-ink/10 bg-surface px-3 text-sm font-medium text-rose transition-colors hover:border-rose hover:bg-rose-soft disabled:opacity-60"
                        >
                          <Wand2 size={16} className={isGeneratingBarcode ? 'animate-pulse' : ''} />
                          {t('sku_auto_short')}
                        </button>
                      </>
                    )}
                  </div>
                  {duplicateProduct && (
                    <p className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-amber-soft px-2.5 py-1.5 text-xs font-medium text-amber">
                      <AlertTriangle size={13} className="shrink-0" />
                      <span className="min-w-0 flex-1">
                        {t('barcode_duplicate_warning')}: {duplicateProduct.name}
                      </span>
                      <Link href={`/products/${duplicateProduct.id}/edit`} className="shrink-0 underline hover:no-underline">
                        {t('view_product_link')}
                      </Link>
                    </p>
                  )}
                </div>
              </div>
              <ExtraBarcodesInput value={extraBarcodes} onChange={setExtraBarcodes} main={barcode} disabled={!canManage} />
            </section>

            <div className="h-px bg-ink/10" />

            {/* ---- QOLDIQ ---- */}
            <section className="space-y-3">
              <h2 className={sectionTitle}>{t('pe_stock')}</h2>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-ink/15 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-data text-[26px] font-semibold leading-none text-ink">{formatNumber(totalStock)}</p>
                  <p className="mt-1.5 text-[13px] text-warm-gray">
                    {hasVariants
                      ? variants.map((v) => `${v.label}: ${formatNumber(v.stock)}`).join(' · ')
                      : stock.length > 1
                      ? stock.map((s) => `${s.store}: ${formatNumber(s.total)}`).join(' · ')
                      : stock.length === 0
                        ? t('pe_no_stock')
                        : t('qr_current')}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {canReceive && (
                    <Button type="button" variant="secondary" onClick={() => setReceiveOpen(true)} className="w-full justify-center">
                      <PackagePlus size={16} className="mr-1.5" />
                      {t('qr_title')}
                    </Button>
                  )}
                  {canWriteOff && totalStock > 0 && !hasVariants && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setWriteOffOpen(true)}
                      className="w-full justify-center bg-danger/[0.08] text-danger hover:bg-danger/[0.14]"
                    >
                      <PackageMinus size={16} className="mr-1.5" />
                      {t('wo_title')}
                    </Button>
                  )}
                </div>
              </div>
            </section>

            <div className="h-px bg-ink/10" />

            {/* ---- NARXLAR ---- */}
            <section className="space-y-4">
              <h2 className={sectionTitle}>{t('section_pricing')}</h2>
              <div className="grid grid-cols-1 gap-4 rounded-xl bg-porcelain/60 p-4 sm:grid-cols-2">
                {canSeeCost && (
                  <PriceField label={t('field_cost_price')} name="costPrice" value={costPrice} onChange={handleCostChange} error={errors.costPrice} />
                )}
                {isAdmin ? (
                  <PriceField label={t('field_sale_price')} name="salePrice" value={salePrice} onChange={handleSaleChange} error={errors.salePrice} />
                ) : (
                  <div>
                    <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('field_sale_price')}</label>
                    <div className={`${INPUT_CLASS} bg-ink/5 font-data text-warm-gray`}>
                      {formatNumber(Number(product.sale_price))} {t('som')}
                    </div>
                  </div>
                )}
                {canSeeCost && (
                  <div>
                    <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('margin_percent')}</label>
                    <div className="relative">
                      <input
                        type="number"
                        value={marginInput}
                        onChange={(e) => handleMarginChange(e.target.value)}
                        step="0.1"
                        disabled={!isAdmin}
                        className={`${INPUT_CLASS} pr-8 font-data disabled:bg-ink/5 disabled:text-warm-gray`}
                      />
                      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-warm-gray">%</span>
                    </div>
                  </div>
                )}
                <PriceField
                  label={t('wholesale_price_field')}
                  name="wholesalePrice"
                  value={wholesalePrice}
                  onChange={setWholesalePrice}
                  hint={t('hint_optional')}
                />
              </div>
              <Field
                label={t('pe_min_label')}
                name="minQuantity"
                type="number"
                defaultValue={minQuantity ?? undefined}
                error={errors.minQuantity}
                hint={t('pe_min_hint')}
                disabled={!canManage}
              />
            </section>

            <div className="h-px bg-ink/10" />

            {/* ---- TASNIFLASH ---- */}
            <section className="space-y-4">
              <h2 className={sectionTitle}>{t('section_classification')}</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <QuickAddSelect
                  label={t('category')}
                  name="categoryId"
                  options={categories}
                  defaultValue={product.categories?.id}
                  manage={canManage ? taxonomyManage('category') : undefined}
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
                  manage={canManage ? taxonomyManage('brand') : undefined}
                  onCreate={async (name) => {
                    const b = await createBrandAction(name);
                    return { id: b.id, name: b.name };
                  }}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('unit_of_measure')}</label>
                  <select name="unit" defaultValue={product.unit ?? 'dona'} disabled={!canManage} className={INPUT_CLASS}>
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
              <div className="flex flex-wrap gap-2">
                {originalEnabled && (
                  <label className="cursor-pointer">
                    <input type="checkbox" name="isOriginal" defaultChecked={product.is_original ?? false} disabled={!canManage} className="peer sr-only" />
                    <span className={CHIP}>
                      <BadgeCheck size={14} />
                      Original
                    </span>
                  </label>
                )}
                <label className="cursor-pointer">
                  <input type="checkbox" name="isWeighted" defaultChecked={product.is_weighted ?? false} disabled={!canManage} className="peer sr-only" />
                  <span className={CHIP}>
                    <Scale size={14} />
                    {t('is_weighted_label')}
                  </span>
                </label>
                <label className="cursor-pointer">
                  <input type="checkbox" name="freePrice" defaultChecked={product.free_price ?? false} disabled={!canManage} className="peer sr-only" />
                  <span className={CHIP}>
                    <Tag size={14} />
                    {t('free_price_label')}
                  </span>
                </label>
                <label className="cursor-pointer">
                  <input type="checkbox" name="isMarked" defaultChecked={product.has_serial_tracking ?? false} disabled={!canManage} className="peer sr-only" />
                  <span className={CHIP}>
                    <Tag size={14} />
                    {t('is_marked_label')}
                  </span>
                </label>
              </div>
              <div>
                <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('description_field')}</label>
                <textarea name="description" rows={3} defaultValue={product.description_i18n?.uz ?? ''} disabled={!canManage} className={INPUT_CLASS} />
              </div>
            </section>

            {submitError && <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{submitError}</p>}

            {/* Telefonda saqlash — tepadagi ✓ tugma; pastdagi tugmalar faqat kompyuterda */}
            {canManage && (
              <div className="hidden justify-end gap-2 border-t border-ink/10 pt-5 sm:flex">
                <Button type="button" variant="secondary" onClick={() => router.back()}>
                  {t('cancel')}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? t('saving') : t('save')}
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Menejer — sotuv narxini so'rov orqali o'zgartiradi (admin yuqorida bevosita) */}
      {!isAdmin && canManage && <PriceRequest product={product} />}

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

      <BarcodeScannerModal
        open={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onDetected={(code) => {
          setBarcode(code);
          setIsScannerOpen(false);
        }}
      />
      {canWriteOff && (
        <WriteOffSheet
          open={writeOffOpen}
          onClose={() => setWriteOffOpen(false)}
          productId={product.id}
          productName={product.name_i18n.uz}
          currentStock={totalStock}
          warehouses={warehouses}
        />
      )}
      {canReceive && (
        <QuickReceiveSheet
          open={receiveOpen}
          onClose={() => setReceiveOpen(false)}
          productId={product.id}
          productName={product.name_i18n.uz}
          currentStock={totalStock}
          currentCost={Number(product.cost_price)}
          showCost={canSeeCost}
          warehouses={warehouses}
          variants={hasVariants ? variants : undefined}
        />
      )}
    </div>
  );
}

function PriceRequest({ product }: { product: Product }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [newPrice, setNewPrice] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSuccess(null);
    const price = Number(newPrice);
    if (!Number.isFinite(price) || price < 0) return setError(t('price_invalid'));
    setIsSubmitting(true);
    try {
      await requestPriceChangeAction({ productId: product.id, newPrice: price, reason });
      setSuccess(t('price_request_sent'));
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
        <div className="space-y-3">
          <p className="text-sm text-warm-gray">{t('price_needs_approval')}</p>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              step="0.01"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              placeholder={t('new_price_placeholder')}
              className={`${INPUT_CLASS} font-data`}
            />
            <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('reason')} className={INPUT_CLASS} />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          {success && <p className="text-sm text-sage">{success}</p>}
          <Button size="sm" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? t('submitting') : t('submit_for_approval_button')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
