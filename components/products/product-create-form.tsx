'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { useCallback, useEffect, useState } from 'react';
import { VariantBuilder, type VariantOption, type VariantRow } from '@/components/products/variant-builder';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, Barcode as BarcodeIcon, Scale, Tag, Wand2, X } from 'lucide-react';
import { createProductWithVariantsAction, createProductSafeAction, createCategoryAction, createBrandAction, findProductByBarcodeAction, generateSkuFromNameAction, generateBarcodeAction } from '@/lib/actions/products';
import { createSupplierAction } from '@/lib/actions/suppliers';
import { receiveStockBatchAction } from '@/lib/actions/warehouse';
import { ImageDropzone, SelectedImagesGrid } from '@/components/products/image-picker-parts';
import { uploadProductImageAction } from '@/lib/actions/product-images';
import { processImageEnterprise } from '@/lib/utils/image-processing';
import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, type Option } from './form-fields';
import { QuickAddSelect } from './quick-add-select';
import { ExtraBarcodesInput } from './extra-barcodes-input';
import { BarcodeScannerModal } from './barcode-scanner-modal';

export const UNIT_KEYS = ['dona', 'kg', 'litr', 'metr', 'quti', 'flakon'] as const;
export const UNIT_LABEL_KEY: Record<(typeof UNIT_KEYS)[number], string> = {
  dona: 'unit_dona',
  kg: 'unit_kg',
  litr: 'unit_litr',
  metr: 'unit_metr',
  quti: 'unit_quti',
  flakon: 'unit_flakon',
};

export const INPUT_CLASS =
  'w-full rounded-lg border border-ink/10 bg-surface px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-rose focus:ring-4 focus:ring-rose-soft/40';

/** margin% = (sale - cost) / sale * 100 — "sotuvdan qoladigan foiz". */
export function marginFromPrices(cost: number, sale: number): number | null {
  if (!Number.isFinite(cost) || !Number.isFinite(sale) || sale <= 0) return null;
  return ((sale - cost) / sale) * 100;
}
/** Teskari: berilgan tannarx va foizdan sotuv narxini hisoblaydi. */
export function saleFromMargin(cost: number, marginPercent: number): number | null {
  if (!Number.isFinite(cost) || !Number.isFinite(marginPercent) || marginPercent >= 100) return null;
  return cost / (1 - marginPercent / 100);
}

/** Fayl kalitini nom+hajm bo'yicha aniqlaydi — bir xil faylning ikki marta
 * qo'shilishini oldini olish uchun (masalan drag&drop qayta qilinganda). */
function fileKey(file: File): string {
  return `${file.name}-${file.size}`;
}

/** Narx inputidan faqat raqam va bitta kasr nuqtasini qoldiradi — foydalanuvchi
 * kiritgan bo'shliqlarni (ming ajratuvchi) va boshqa belgilarni tozalaydi. */
function stripPriceInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
}

/** "150000" → "150 000" — minglik guruhlarini bo'shliq bilan ajratib ko'rsatadi.
 * ✅ Intl/toLocaleString ATAYLAB ishlatilmayapti (server/brauzer orasida
 * turlicha natija berishi mumkin — lib/utils/format.ts'dagi izohga qarang);
 * bu yerda faqat client-side, foydalanuvchi kiritayotgan qiymatni EKRANDA
 * ko'rsatish uchun qo'lda formatlanadi — hisob-kitoblarga taʼsir qilmaydi. */
function formatPriceDisplay(value: string): string {
  if (!value) return '';
  const [intPart, decPart] = value.split('.');
  const withSpaces = (intPart || '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return decPart !== undefined ? `${withSpaces}.${decPart}` : withSpaces;
}

/** Narx maydoni — yozayotganda minglik guruhlarini bo'shliq bilan ajratib
 * ko'rsatadi va oxirida "so'm" birligini chiqaradi (tashqi state har doim
 * "toza" raqam satrini saqlaydi, formatlash faqat ko'rinishda). */
export function PriceField({
  label,
  name,
  value,
  onChange,
  error,
  required,
  hint,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (raw: string) => void;
  error?: string;
  required?: boolean;
  hint?: string;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium text-ink">
        {label} {required && <span className="text-rose">*</span>}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          type="text"
          inputMode="decimal"
          value={formatPriceDisplay(value)}
          onChange={(e) => onChange(stripPriceInput(e.target.value))}
          className={`${INPUT_CLASS} pr-12 font-data`}
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-warm-gray">
          {t('som')}
        </span>
      </div>
      {hint && !error && <p className="mt-1 text-xs text-warm-gray">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function ProductCreateForm({
  categories,
  brands,
  suppliers,
  warehouses,
  canAddInitialStock,
}: {
  categories: Option[];
  brands: Option[];
  suppliers: Option[];
  warehouses: Option[];
  canAddInitialStock: boolean;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();
  const { showToast } = useToast();

  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [extraBarcodes, setExtraBarcodes] = useState<string[]>([]);
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [initialQuantity, setInitialQuantity] = useState('');
  // ✅ TUZATILDI: standart ombor endi ro'yxatdagi BIRINCHISI emas, aynan
  // "Markaziy ombor" — chunki kassadagi (POS) sotuvlar har doim shu
  // ombordan yechiladi (filial → ombor bog'lanishi orqali). Agar "Markaziy
  // ombor" topilmasa, ro'yxatdagi birinchisiga tushiladi (zaxira variant).
  const defaultWarehouseId = warehouses.find((w) => w.name === 'Markaziy ombor')?.id ?? warehouses[0]?.id ?? '';
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId);
  const [barcode, setBarcode] = useState('');
  const [isGeneratingBarcode, setIsGeneratingBarcode] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [duplicateProduct, setDuplicateProduct] = useState<{ id: string; name: string } | null>(null);
  const [isCheckingBarcode, setIsCheckingBarcode] = useState(false);
  const [marginInput, setMarginInput] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  // Variantlar (rang, o'lcham...)
  const [variantsOn, setVariantsOn] = useState(false);
  const [variantData, setVariantData] = useState<{ options: VariantOption[]; rows: VariantRow[] }>({ options: [], rows: [] });
  const [skuInput, setSkuInput] = useState('');
  const [isGeneratingSku, setIsGeneratingSku] = useState(false);
  const [skuNote, setSkuNote] = useState<string | null>(null);
  const onVariantsChange = useCallback((d: { options: VariantOption[]; rows: VariantRow[] }) => setVariantData(d), []);

  useEffect(() => {
    const trimmed = barcode.trim();
    if (!trimmed) {
      setDuplicateProduct(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsCheckingBarcode(true);
      try {
        const existing = await findProductByBarcodeAction(trimmed);
        if (!cancelled) {
          setDuplicateProduct(existing ? { id: existing.id, name: existing.name_i18n?.uz || existing.sku } : null);
        }
      } catch {
        // Dublikat tekshiruvi ixtiyoriy/maslahat xarakterida — xato bo'lsa
        // ham forma to'ldirishga xalaqit bermasin.
      } finally {
        if (!cancelled) setIsCheckingBarcode(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [barcode]);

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

  function addFiles(files: FileList | File[]) {
    const incoming = Array.from(files);
    setSelectedFiles((prev) => {
      const seen = new Set(prev.map(fileKey));
      const merged = [...prev];
      for (const file of incoming) {
        const key = fileKey(file);
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(file);
        }
      }
      return merged;
    });
  }

  function removeFile(index: number) {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function uploadImagesFor(productId: string) {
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
              await uploadProductImageAction(productId, fd, {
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
              await uploadProductImageAction(productId, fd, {
                contentHash: processed.contentHash,
                width: processed.width,
                height: processed.height,
                blurDataUrl: processed.blurDataUrl,
              });
            }
          } catch {
            showToast(`${t('images_title')}: ${i + 1} — ${t('error_occurred')}`, 'error');
            // Bitta rasm muvaffaqiyatsiz bo'lsa ham davom etamiz —
            // mahsulot allaqachon yaratilgan, tahrirlash sahifasida
            // qayta urinish mumkin.
          }
        }
      }

  }

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setErrors({});

    const sku = (formData.get('sku') as string)?.trim();
    const nameUz = (formData.get('nameUz') as string)?.trim();
    const cost = Number(costPrice);
    const sale = Number(salePrice);
    const wholesale = wholesalePrice ? Number(wholesalePrice) : 0;
    const minQuantity = formData.get('minQuantity') ? Number(formData.get('minQuantity')) : undefined;

    const fieldErrors: Record<string, string> = {};
    if (!nameUz || nameUz.length < 2) fieldErrors.nameUz = t('v_title_min2');
    if (!Number.isFinite(cost) || cost < 0) fieldErrors.costPrice = t('v_cost_bad');
    if (!Number.isFinite(sale) || sale < 0) fieldErrors.salePrice = t('v_sale_bad');
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    const activeVariants = variantData.rows.filter((r) => r.enabled);
    if (variantsOn && activeVariants.length === 0) {
      setSubmitError(t('vb_err_empty'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (variantsOn) {
        const res = await createProductWithVariantsAction({
          base: {
            sku: sku || undefined,
            nameI18n: { uz: nameUz },
            descriptionI18n: { uz: (formData.get('description') as string) || '' },
            categoryId: (formData.get('categoryId') as string) || undefined,
            brandId: (formData.get('brandId') as string) || undefined,
            unit: (formData.get('unit') as string) || 'dona',
            costPrice: cost,
            salePrice: sale,
            wholesalePrice: wholesale,
            primarySupplierId: (formData.get('primarySupplierId') as string) || undefined,
          },
          options: variantData.options,
          variants: activeVariants.map((r) => ({
            attributes: r.attributes,
            sku: r.sku || undefined,
            barcode: r.barcode || undefined,
            salePrice: String(r.salePrice ?? '').trim() === '' ? sale : Number(r.salePrice),
            costPrice: Number(r.costPrice) || cost,
            quantity: Number(r.quantity) || 0,
          })),
          warehouseId: canAddInitialStock ? warehouseId || undefined : undefined,
        });
        if (!res.id) throw new Error(res.error ?? t('error_occurred'));
        if (res.error) showToast(res.error, 'error');
        await uploadImagesFor(res.id);
        showToast(t('saved'), 'success');
        router.replace('/products');
        router.refresh();
        return;
      }

      const created = await createProductSafeAction({
        sku: sku || undefined,
        barcode: barcode.trim() || undefined,
        extraBarcodes,
        nameI18n: { uz: nameUz },
        descriptionI18n: { uz: (formData.get('description') as string) || '' },
        categoryId: (formData.get('categoryId') as string) || undefined,
        brandId: (formData.get('brandId') as string) || undefined,
        unit: (formData.get('unit') as string) || 'dona',
        costPrice: cost,
        salePrice: sale,
        wholesalePrice: wholesale,
        isWeighted: formData.get('isWeighted') === 'on',
        freePrice: formData.get('freePrice') === 'on',
        hasSerialTracking: formData.get('isMarked') === 'on',
        primarySupplierId: (formData.get('primarySupplierId') as string) || undefined,
        minQuantity,
        warehouseId: warehouseId || undefined,
      });
      if (!created.product) throw new Error(created.error);
      const product = created.product;

      const qty = Number(initialQuantity);
      if (canAddInitialStock && initialQuantity && Number.isFinite(qty) && qty > 0 && warehouseId) {
        try {
          setUploadProgress(t('field_initial_quantity'));
          await receiveStockBatchAction({
            productId: product.id,
            warehouseId,
            quantity: qty,
            costPrice: cost,
          });
        } catch (e) {
          // ✅ Mahsulot allaqachon yaratilgan — boshlang'ich miqdor kiritish
          // muvaffaqiyatsiz bo'lsa ham jarayonni to'xtatmaymiz, faqat
          // tahrirlash sahifasiga o'tishdan oldin toast bilan xabar beramiz
          // (ToastProvider layout darajasida — navigatsiyadan keyin ham
          // ko'rinadi).
          showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
        } finally {
          setUploadProgress(null);
        }
      }

      await uploadImagesFor(product.id);

      showToast(t('saved'), 'success');
      // Yaratilgandan keyin katalogga qaytamiz (Billz'dagidek).
      router.replace('/products');
      router.refresh();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  }

  return (
    <>
    <Card className="rounded-2xl">
      <CardContent className="p-5 sm:p-6">
        <form action={handleSubmit} className="space-y-8">
          {/* ---- RASMLAR ---- */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-warm-gray">{t('images_title')}</h2>
            {selectedFiles.length === 0 ? (
              <ImageDropzone cameraLabel={t('take_photo')} onFiles={addFiles} title={t('images_dropzone_cta')} hint={t('upload_images_hint')} />
            ) : (
              <SelectedImagesGrid
                files={selectedFiles}
                onRemove={removeFile}
                onAdd={addFiles}
                removeLabel={t('delete')}
                addLabel={t('images_dropzone_cta')}
              />
            )}
          </section>

          <div className="h-px bg-ink/10" />

          {/* ---- ASOSIY MA'LUMOTLAR ---- */}
          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-warm-gray">
              {t('section_basic_info')}
            </h2>
            <Field label={t('product_name_simple')} name="nameUz" error={errors.nameUz} required />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sku" className="mb-1 block text-sm font-medium text-ink">
                  SKU
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="sku"
                    name="sku"
                    type="text"
                    value={skuInput}
                    onChange={(e) => setSkuInput(e.target.value)}
                    className={INPUT_CLASS}
                  />
                  <button
                    type="button"
                    disabled={isGeneratingSku}
                    onClick={async (e) => {
                      const nameEl = e.currentTarget.form?.elements.namedItem('nameUz') as HTMLInputElement | null;
                      const name = nameEl?.value.trim() ?? '';
                      if (!name) {
                        setSkuNote(t('sku_need_name'));
                        nameEl?.focus();
                        return;
                      }
                      setSkuNote(null);
                      setIsGeneratingSku(true);
                      try {
                        setSkuInput(await generateSkuFromNameAction(name));
                      } catch {
                        setSkuNote(t('error_occurred'));
                      } finally {
                        setIsGeneratingSku(false);
                      }
                    }}
                    aria-label={t('sku_auto')}
                    title={t('sku_auto')}
                    className="flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-ink/10 bg-surface px-3 text-sm font-medium text-rose transition-colors hover:border-rose hover:bg-rose-soft disabled:opacity-60"
                  >
                    <Wand2 size={16} className={isGeneratingSku ? 'animate-pulse' : ''} />
                    {t('sku_auto_short')}
                  </button>
                </div>
                {errors.sku ? (
                  <p className="mt-1 text-xs text-red-700">{errors.sku}</p>
                ) : (
                  <p className={`mt-1 text-xs ${skuNote ? 'text-amber' : 'text-warm-gray'}`}>{skuNote ?? t('sku_optional_hint')}</p>
                )}
              </div>
              <div>
                <label htmlFor="barcode" className="mb-1 block text-sm font-medium text-ink">
                  {t('field_barcode')}
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="barcode"
                    name="barcode"
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className={INPUT_CLASS}
                  />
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
                </div>
                {isCheckingBarcode && <p className="mt-1 text-xs text-warm-gray">{t('loading')}</p>}
                {!isCheckingBarcode && duplicateProduct && (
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
            <ExtraBarcodesInput value={extraBarcodes} onChange={setExtraBarcodes} main={barcode} />

            {canAddInitialStock && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-dashed border-ink/15 p-4 sm:grid-cols-2">
                <Field
                  label={t('field_initial_quantity')}
                  name="initialQuantity"
                  type="number"
                  value={initialQuantity}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInitialQuantity(e.target.value)}
                  hint={t('initial_quantity_hint')}
                />
                {warehouses.length > 1 && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-ink">{t('warehouse')}</label>
                    <select
                      value={warehouseId}
                      onChange={(e) => setWarehouseId(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </section>

          <div className="h-px bg-ink/10" />

          {/* ---- NARXLAR: Tannarx → Sotuv narxi → Foiz (ikki tomonlama) → Ulgurji narx ---- */}
          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-warm-gray">
              {t('section_pricing')}
            </h2>
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-porcelain/60 p-4 sm:grid-cols-2">
{canSeeCost && (<PriceField
                label={t('field_cost_price')}
                name="costPrice"
                value={costPrice}
                onChange={handleCostChange}
                error={errors.costPrice}
                required
              />)}
              <PriceField
                label={t('field_sale_price')}
                name="salePrice"
                value={salePrice}
                onChange={handleSaleChange}
                error={errors.salePrice}
                required
              />
              {canSeeCost && (
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">{t('margin_percent')}</label>
                <div className="relative">
                  <input
                    type="number"
                    value={marginInput}
                    onChange={(e) => handleMarginChange(e.target.value)}
                    step="0.1"
                    className={`${INPUT_CLASS} pr-8 font-data`}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-warm-gray">
                    %
                  </span>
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

            <Field label={t('field_min_stock')} name="minQuantity" type="number" hint={t('hint_optional')} />
          </section>

          <div className="h-px bg-ink/10" />

          {/* ---- VARIANTLAR: rang, o'lcham va h.k. ---- */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-warm-gray">{t('vb_title')}</h2>
                <p className="mt-1 text-[13px] text-warm-gray">{t('vb_hint')}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={variantsOn}
                onClick={() => setVariantsOn((v) => !v)}
                className={`inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${variantsOn ? 'bg-rose' : 'bg-ink/[0.16]'}`}
              >
                <span className={`block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-200 ${variantsOn ? 'translate-x-[20px]' : 'translate-x-0'}`} />
              </button>
            </div>
            {variantsOn && (
              <VariantBuilder baseSku={skuInput.trim()} baseSale={salePrice} baseCost={costPrice} onChange={onVariantsChange} />
            )}
          </section>

          <div className="h-px bg-ink/10" />

          {/* ---- TASNIFLASH ---- */}
          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-warm-gray">
              {t('section_classification')}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">{t('unit_of_measure')}</label>
                <select name="unit" defaultValue="dona" className={INPUT_CLASS}>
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

            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer">
                <input type="checkbox" name="isWeighted" className="peer sr-only" />
                <span className="flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors peer-checked:border-rose peer-checked:bg-rose-soft peer-checked:text-rose peer-focus-visible:ring-4 peer-focus-visible:ring-rose-soft/40">
                  <Scale size={14} />
                  {t('is_weighted_label')}
                </span>
              </label>
              <label className="cursor-pointer">
                <input type="checkbox" name="freePrice" defaultChecked className="peer sr-only" />
                <span className="flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors peer-checked:border-rose peer-checked:bg-rose-soft peer-checked:text-rose peer-focus-visible:ring-4 peer-focus-visible:ring-rose-soft/40">
                  <Tag size={14} />
                  {t('free_price_label')}
                </span>
              </label>
              <label className="cursor-pointer">
                <input type="checkbox" name="isMarked" className="peer sr-only" />
                <span className="flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors peer-checked:border-rose peer-checked:bg-rose-soft peer-checked:text-rose peer-focus-visible:ring-4 peer-focus-visible:ring-rose-soft/40">
                  <Tag size={14} />
                  {t('is_marked_label')}
                </span>
              </label>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink">{t('description_field')}</label>
              <textarea name="description" rows={3} className={INPUT_CLASS} />
            </div>
          </section>



          {submitError && (
            <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{submitError}</p>
          )}

          <div className="flex justify-end gap-2 border-t border-ink/10 pt-5">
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
    <BarcodeScannerModal
      open={isScannerOpen}
      onClose={() => setIsScannerOpen(false)}
      onDetected={(code) => {
        setBarcode(code);
        setIsScannerOpen(false);
      }}
    />
    </>
  );
}
