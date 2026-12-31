'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VariantBuilder, type VariantOption, type VariantRow } from '@/components/products/variant-builder';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, Barcode as BarcodeIcon, Check, ChevronDown, ChevronRight, Loader2, Plus, Scale, Tag } from 'lucide-react';
import { PickerField } from '@/components/ui/picker-field';
import { taxonomyManage } from '@/lib/taxonomy-manage';
import { createProductWithVariantsAction, createProductSafeAction, createCategoryAction, createBrandAction, findProductByBarcodeAction, generateSkuFromNameAction, generateBarcodeAction } from '@/lib/actions/products';
import { createSupplierAction } from '@/lib/actions/suppliers';
import { receiveStockBatchAction } from '@/lib/actions/warehouse';
import { SelectedImagesGrid } from '@/components/products/image-picker-parts';
import { uploadProductImageAction } from '@/lib/actions/product-images';
import { processImageEnterprise, shrinkPhoto } from '@/lib/utils/image-processing';
import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { type Option } from './form-fields';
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
  'w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40 focus:ring-4 focus:ring-rose-soft/40';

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
      <label htmlFor={name} className="mb-1.5 block text-[14px] font-medium text-ink">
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
  initialVariants = false,
  canManageTax = false,
}: {
  categories: Option[];
  brands: Option[];
  suppliers: Option[];
  warehouses: Option[];
  canAddInitialStock: boolean;
  initialVariants?: boolean;
  /** Brend/turkumni arxivlash va o'chirish (admin, menejer) */
  canManageTax?: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  // AI yordamchi tugmasi: ?name=&price=
  const sp = useSearchParams();
  const [nameUz, setNameUz] = useState(() => (sp.get('name') ?? '').slice(0, 200));
  const [unit, setUnit] = useState('dona');
  const [variantPicker, setVariantPicker] = useState(false);
  const [qtyByWh, setQtyByWh] = useState<Record<string, string>>({});
  const [brandId, setBrandId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [isWeighted, setIsWeighted] = useState(false);
  const [freePrice, setFreePrice] = useState(true);
  const [isMarked, setIsMarked] = useState(false);
  // Qoralama: forma to'ldirilayotganda boshqa bo'limga o'tilsa (masalan, mijozga sotish uchun) yo'qolmasin.
  const [draftReady, setDraftReady] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();
  const { showToast } = useToast();

  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState(() => (sp.get('price') ?? '').replace(/[^0-9]/g, '').slice(0, 12));
  const [extraBarcodes, setExtraBarcodes] = useState<string[]>([]);
  const [wholesalePrice, setWholesalePrice] = useState('');
  // ✅ TUZATILDI: standart ombor endi ro'yxatdagi BIRINCHISI emas, aynan
  // "Markaziy ombor" — chunki kassadagi (POS) sotuvlar har doim shu
  // ombordan yechiladi (filial → ombor bog'lanishi orqali). Agar "Markaziy
  // ombor" topilmasa, ro'yxatdagi birinchisiga tushiladi (zaxira variant).
  const defaultWarehouseId = warehouses.find((w) => w.name === 'Markaziy ombor')?.id ?? warehouses[0]?.id ?? '';
  const [warehouseId] = useState(defaultWarehouseId);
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
  const [variantsOn, setVariantsOn] = useState(initialVariants);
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

  useEffect(() => {
    try {
      // AI tugmasi bilan ochilgan bo'lsa — eski qoralama emas, AI to'ldirgan qiymatlar qoladi
      const raw = sp.get('name') ? null : localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d === 'object' && (d.nameUz || d.salePrice || d.costPrice || d.barcode)) {
          setNameUz(d.nameUz ?? '');
          setSkuInput(d.skuInput ?? '');
          setBarcode(d.barcode ?? '');
          setExtraBarcodes(Array.isArray(d.extraBarcodes) ? d.extraBarcodes : []);
          setUnit(d.unit ?? 'dona');
          setCostPrice(d.costPrice ?? '');
          setSalePrice(d.salePrice ?? '');
          setMarginInput(d.marginInput ?? '');
          setWholesalePrice(d.wholesalePrice ?? '');
          setQtyByWh(d.qtyByWh ?? {});
          setBrandId(d.brandId ?? '');
          setSupplierId(d.supplierId ?? '');
          setCategoryId(d.categoryId ?? '');
          setDescription(d.description ?? '');
          setIsWeighted(!!d.isWeighted);
          setFreePrice(d.freePrice !== false);
          setIsMarked(!!d.isMarked);
          if (!initialVariants && d.variantsOn) setVariantsOn(true);
          setDraftRestored(true);
        }
      }
    } catch {
      /* qoralama ixtiyoriy */
    }
    setDraftReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!draftReady || isSubmitting) return;
    const d = { nameUz, skuInput, barcode, extraBarcodes, unit, costPrice, salePrice, marginInput, wholesalePrice, qtyByWh, brandId, supplierId, categoryId, description, isWeighted, freePrice, isMarked, variantsOn };
    try {
      if (nameUz || salePrice || costPrice || barcode || skuInput || description) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
      else localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  }, [draftReady, isSubmitting, nameUz, skuInput, barcode, extraBarcodes, unit, costPrice, salePrice, marginInput, wholesalePrice, qtyByWh, brandId, supplierId, categoryId, description, isWeighted, freePrice, isMarked, variantsOn]);

  /** Yaratilgach katalogga ORQAGA qaytamiz — tarixda ortiqcha sahifa qolmasin ("‹" ikki marta bosilmasin). */
  function goToCatalog() {
    if (window.history.length > 1) {
      router.back();
      setTimeout(() => router.refresh(), 150);
    } else {
      router.replace('/products');
    }
  }

  function clearDraft() {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  }

  function resetForm() {
    clearDraft();
    setNameUz('');
    setSkuInput('');
    setBarcode('');
    setExtraBarcodes([]);
    setUnit('dona');
    setCostPrice('');
    setSalePrice('');
    setMarginInput('');
    setWholesalePrice('');
    setQtyByWh({});
    setBrandId('');
    setSupplierId('');
    setCategoryId('');
    setDescription('');
    setIsWeighted(false);
    setFreePrice(true);
    setIsMarked(false);
    setDraftRestored(false);
  }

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

  async function addFiles(files: FileList | File[]) {
    const raw = Array.from(files);
    const incoming: File[] = [];
    for (const f of raw) incoming.push(await shrinkPhoto(f).catch(() => f));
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

  /** Rasmlarni yuklaydi; nechtasi yuklanmaganini qaytaradi */
  async function uploadImagesFor(productId: string): Promise<number> {
      let failed = 0;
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
          } catch (e) {
            failed++;
            const msg = e instanceof Error ? e.message : t('error_occurred');
            showToast(`${t('images_title')}: ${i + 1} — ${msg}`, 'error');
            // Bitta rasm muvaffaqiyatsiz bo'lsa ham davom etamiz —
            // mahsulot allaqachon yaratilgan, tahrirlash sahifasida
            // qayta urinish mumkin.
          }
        }
      }
      setUploadProgress(null);
      return failed;
  }

  /** Rasm yuklanmay qolsa — katalogga emas, mahsulot tahrirlashga o'tamiz: rasm shu yerda qayta qo'shiladi */
  function afterCreate(productId: string, failed: number) {
    clearDraft();
    if (failed > 0) {
      showToast(`Mahsulot yaratildi, lekin ${failed} ta rasm yuklanmadi — shu yerda qayta qo'shing`, 'error');
      router.replace(`/products/${productId}/edit`);
      return;
    }
    showToast(t('saved'), 'success');
    goToCatalog();
  }

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setErrors({});

    const sku = (formData.get('sku') as string)?.trim();
    const nameUz = ((formData.get('nameUz') as string) ?? '').trim();
    const cost = Number(costPrice);
    const sale = Number(salePrice);
    const wholesale = wholesalePrice ? Number(wholesalePrice) : 0;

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
        afterCreate(res.id, await uploadImagesFor(res.id));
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
        warehouseId: warehouseId || undefined,
      });
      if (!created.product) throw new Error(created.error);
      const product = created.product;

      const stockRows = canAddInitialStock
        ? Object.entries(qtyByWh)
            .map(([wid, v]) => [wid, Number(v)] as const)
            .filter(([, q]) => Number.isFinite(q) && q > 0)
        : [];
      if (stockRows.length > 0) {
        try {
          setUploadProgress(t('field_initial_quantity'));
          for (const [wid, q] of stockRows) {
            await receiveStockBatchAction({ productId: product.id, warehouseId: wid, quantity: q, costPrice: cost });
          }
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

      // Yaratilgandan keyin katalogga qaytamiz (Billz'dagidek); rasm yuklanmasa — tahrirlashga.
      afterCreate(product.id, await uploadImagesFor(product.id));
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  }

  const unitOptions = UNIT_KEYS.map((k) => ({ id: k, name: t(UNIT_LABEL_KEY[k] as any) }));

  return (
    <>
    <form id="product-create-form" ref={formRef} action={handleSubmit} className="-mx-4 -mt-4 space-y-3 pb-32 sm:mx-auto sm:mt-0 sm:max-w-2xl">
      {/* ---- Billz uslubidagi tepa panel: Yopish | Yangi tovar | Saqlash ---- */}
      <div
        data-own-header
        className="sticky top-0 z-20 flex items-center justify-between rounded-b-[24px] bg-surface px-5 pb-4 sm:rounded-[24px]"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}
      >
        <button type="button" onClick={() => router.back()} className="text-[17px] text-ink/70">
          {t('close')}
        </button>
        <p className="text-[18px] font-semibold text-ink">{t('new_product_title')}</p>
        <button type="submit" disabled={isSubmitting} className="text-[17px] font-semibold text-rose disabled:opacity-50">
          {isSubmitting ? (uploadProgress ? `${uploadProgress}` : '…') : t('save')}
        </button>
      </div>

      {draftRestored && (
        <div className="mx-4 flex items-center justify-between gap-3 rounded-2xl bg-rose/[0.08] px-4 py-3 sm:mx-0">
          <span className="text-[14px] text-ink">{t('np_draft_restored')}</span>
          <button type="button" onClick={resetForm} className="shrink-0 text-[14px] font-semibold text-rose">
            {t('np_draft_clear')}
          </button>
        </div>
      )}

      {/* ---- RASMLAR ---- */}
      <section className={CARD + ' p-4'}>
        {selectedFiles.length === 0 ? (
          <label className="flex cursor-pointer items-center gap-4">
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => e.target.files && addFiles(e.target.files)} />
            <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-2xl bg-rose/[0.1] text-rose">
              <Plus size={30} />
            </span>
            <span className="min-w-0">
              <span className="block text-[17px] font-medium text-rose">{t('np_photo_cta')}</span>
              <span className="block text-[13px] text-warm-gray">{t('np_photo_format')}</span>
            </span>
          </label>
        ) : (
          <SelectedImagesGrid files={selectedFiles} onRemove={removeFile} onAdd={addFiles} removeLabel={t('delete')} addLabel={t('images_dropzone_cta')} />
        )}
      </section>

      {/* ---- ASOSIY PARAMETRLAR ---- */}
      <Collapsible title={t('np_basic')}>
        <Pill label={t('product_name_simple')} error={errors.nameUz}>
          <input name="nameUz" value={nameUz} onChange={(e) => setNameUz(e.target.value)} placeholder={t('product_name_simple')} className={PILL_INPUT} />
        </Pill>

        <Pill label={t('np_sku')} error={errors.sku} note={skuNote}>
          <input name="sku" value={skuInput} onChange={(e) => setSkuInput(e.target.value)} placeholder={t('np_sku')} className={PILL_INPUT} />
          <button
            type="button"
            disabled={isGeneratingSku}
            onClick={async () => {
              const name = nameUz.trim();
              if (!name) {
                setSkuNote(t('sku_need_name'));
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
            className={PILL_ACTION}
          >
            {isGeneratingSku ? <Loader2 size={18} className="animate-spin" /> : t('np_generate')}
          </button>
        </Pill>

        {!variantsOn && (
          <>
            <Pill label={t('field_barcode')}>
              <input name="barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder={t('field_barcode')} className={PILL_INPUT} />
              <button type="button" onClick={() => setIsScannerOpen(true)} aria-label={t('pos_scan_button')} className="flex h-full w-11 shrink-0 items-center justify-center text-warm-gray">
                <BarcodeIcon size={20} />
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
                className={PILL_ACTION}
              >
                {isGeneratingBarcode ? <Loader2 size={18} className="animate-spin" /> : t('np_generate')}
              </button>
            </Pill>
            {isCheckingBarcode && <p className="-mt-1 px-2 text-xs text-warm-gray">{t('loading')}</p>}
            {!isCheckingBarcode && duplicateProduct && (
              <p className="flex items-center gap-1.5 rounded-xl bg-amber-soft px-3 py-2 text-xs font-medium text-amber">
                <AlertTriangle size={13} className="shrink-0" />
                <span className="min-w-0 flex-1">
                  {t('barcode_duplicate_warning')}: {duplicateProduct.name}
                </span>
                <Link href={`/products/${duplicateProduct.id}/edit`} className="shrink-0 underline">
                  {t('view_product_link')}
                </Link>
              </p>
            )}
            <ExtraBarcodesInput value={extraBarcodes} onChange={setExtraBarcodes} main={barcode} />
          </>
        )}

        <PickerField row label={t('unit_of_measure')} name="unit" options={unitOptions} value={unit} onChange={setUnit} allowEmpty={false} />

        <button
          type="button"
          onClick={() => setVariantPicker(true)}
          className="flex h-14 w-full items-center justify-between gap-3 rounded-2xl bg-ink/[0.045] px-5 text-left text-[16px] active:bg-ink/[0.07]"
        >
          <span className="text-ink">{t('np_variativity')}</span>
          <span className="flex items-center gap-1.5 text-rose">
            {variantsOn ? t('np_variative') : t('np_not_variative')}
            <ChevronRight size={20} />
          </span>
        </button>
      </Collapsible>

      {/* ---- NARXLARI ---- */}
      <Collapsible title={t('np_prices')}>
        {canSeeCost && (
          <Pill label={t('np_cost')} error={errors.costPrice}>
            <input inputMode="decimal" value={formatPriceDisplay(costPrice)} onChange={(e) => handleCostChange(stripPriceInput(e.target.value))} placeholder={t('np_cost')} className={PILL_INPUT + ' font-data'} />
            <span className={PILL_SUFFIX}>UZS</span>
          </Pill>
        )}
        <Pill label={t('np_sale')} error={errors.salePrice}>
          <input inputMode="decimal" value={formatPriceDisplay(salePrice)} onChange={(e) => handleSaleChange(stripPriceInput(e.target.value))} placeholder={t('np_sale')} className={PILL_INPUT + ' font-data'} />
          <span className={PILL_SUFFIX}>UZS</span>
        </Pill>
        {canSeeCost && (
          <Pill label={t('np_markup')}>
            <input type="number" inputMode="decimal" step="0.1" value={marginInput} onChange={(e) => handleMarginChange(e.target.value)} placeholder={t('np_markup')} className={PILL_INPUT + ' font-data'} />
            <span className={PILL_SUFFIX}>%</span>
          </Pill>
        )}
        <Pill label={t('np_wholesale')}>
          <input inputMode="decimal" value={formatPriceDisplay(wholesalePrice)} onChange={(e) => setWholesalePrice(stripPriceInput(e.target.value))} placeholder={t('np_wholesale')} className={PILL_INPUT + ' font-data'} />
          <span className={PILL_SUFFIX}>UZS</span>
        </Pill>
      </Collapsible>

      {/* ---- VARIANTLAR ---- */}
      {variantsOn && (
        <Collapsible title={t('vb_title')}>
          <p className="px-1 text-[13px] text-warm-gray">{t('vb_hint')}</p>
          <VariantBuilder baseSku={skuInput.trim()} baseSale={salePrice} baseCost={costPrice} onChange={onVariantsChange} showQty={canAddInitialStock} />
        </Collapsible>
      )}

      {/* ---- TOVARLAR SONI (har bir do'kon/ombor bo'yicha) ---- */}
      {canAddInitialStock && !variantsOn && warehouses.length > 0 && (
        <Collapsible title={t('np_stock')}>
          {warehouses.map((w) => (
            <div key={w.id} className="flex h-14 items-stretch overflow-hidden rounded-2xl bg-ink/[0.045] focus-within:ring-2 focus-within:ring-rose/30">
              <span className="flex min-w-0 max-w-[60%] shrink-0 items-center px-5"><span className="truncate text-[16px] text-ink">{w.name}</span></span>
              <span className="w-px bg-ink/[0.08]" />
              <span className="flex min-w-0 flex-1 items-center">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={qtyByWh[w.id] ?? ''}
                  onChange={(e) => setQtyByWh((m) => ({ ...m, [w.id]: e.target.value }))}
                  placeholder="0"
                  className="h-full min-w-0 flex-1 bg-transparent pl-3 text-right font-data text-[16px] text-ink outline-none placeholder:text-warm-gray/70"
                />
                <span className="px-4 text-[15px] text-warm-gray">{t(UNIT_LABEL_KEY[unit as keyof typeof UNIT_LABEL_KEY] as any) ?? ''}</span>
              </span>
            </div>
          ))}
        </Collapsible>
      )}

      {/* ---- XUSUSIYATLAR ---- */}
      <Collapsible title={t('np_properties')}>
        <PickerField
          row
          label={t('np_brand')}
          name="brandId"
          value={brandId}
          onChange={setBrandId}
          options={brands}
          manage={canManageTax ? taxonomyManage('brand') : undefined}
          onCreate={async (name) => {
            const b = await createBrandAction(name);
            return { id: b.id, name: b.name };
          }}
        />
        <PickerField
          row
          label={t('np_supplier')}
          name="primarySupplierId"
          value={supplierId}
          onChange={setSupplierId}
          options={suppliers}
          onCreate={async (name) => {
            const s = await createSupplierAction({ name });
            return { id: s.id, name: s.name };
          }}
        />
        <PickerField
          row
          label={t('np_category')}
          name="categoryId"
          value={categoryId}
          onChange={setCategoryId}
          options={categories}
          manage={canManageTax ? taxonomyManage('category') : undefined}
          onCreate={async (name) => {
            const c = await createCategoryAction({ name });
            return { id: c.id, name: c.name };
          }}
        />
        <textarea name="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder={t('np_description')} className="w-full rounded-2xl bg-ink/[0.045] px-5 py-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/80 focus:ring-2 focus:ring-rose/30" />
        <SwitchRow name="isWeighted" icon={<Scale size={18} />} label={t('is_weighted_label')} on={isWeighted} onChange={setIsWeighted} />
        <SwitchRow name="freePrice" icon={<Tag size={18} />} label={t('free_price_label')} on={freePrice} onChange={setFreePrice} />
        <SwitchRow name="isMarked" icon={<Tag size={18} />} label={t('is_marked_label')} on={isMarked} onChange={setIsMarked} />
      </Collapsible>

      {submitError && <p className="mx-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 sm:mx-0">{submitError}</p>}

      <div className="px-4 sm:px-0">
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white transition-opacity active:opacity-80 disabled:opacity-60"
        >
          {isSubmitting && <Loader2 size={18} className="animate-spin" />}
          {isSubmitting ? (uploadProgress ? `${t('uploading')} ${uploadProgress}` : t('saving')) : t('save')}
        </button>
      </div>
    </form>

    {/* Variativlik tanlovi */}
    {variantPicker && (
      <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
        <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setVariantPicker(false)} aria-hidden="true" />
        <div className="relative w-full max-w-md space-y-2 rounded-t-[28px] bg-surface px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-5 shadow-2xl animate-slide-up sm:rounded-[28px] sm:pb-4">
          <p className="pb-2 text-center text-[19px] font-bold text-ink">{t('np_variativity')}</p>
          {[
            { on: false, title: t('np_not_variative'), desc: t('np_not_variative_desc') },
            { on: true, title: t('np_variative'), desc: t('np_variative_desc') },
          ].map((o) => (
            <button
              key={String(o.on)}
              type="button"
              onClick={() => {
                setVariantsOn(o.on);
                setVariantPicker(false);
              }}
              className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left ${variantsOn === o.on ? 'border-rose bg-rose/[0.05]' : 'border-transparent bg-ink/[0.045]'}`}
            >
              <span className="min-w-0 flex-1">
                <span className={`block text-[17px] font-semibold ${variantsOn === o.on ? 'text-rose' : 'text-ink'}`}>{o.title}</span>
                <span className="block text-[13px] text-warm-gray">{o.desc}</span>
              </span>
              {variantsOn === o.on && <Check size={20} className="text-rose" />}
            </button>
          ))}
          <button type="button" onClick={() => setVariantPicker(false)} className="mt-2 h-14 w-full rounded-2xl bg-ink/[0.045] text-[17px] font-medium text-ink/70">
            {t('close')}
          </button>
        </div>
      </div>
    )}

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

const CARD = 'rounded-[24px] bg-surface';
const DRAFT_KEY = 'merko:product:new-draft';
const PILL_INPUT = 'h-full min-w-0 flex-1 bg-transparent px-5 text-[16px] text-ink outline-none placeholder:text-warm-gray/80';
const PILL_ACTION = 'flex h-full shrink-0 items-center px-5 text-[16px] font-medium text-rose disabled:opacity-60';
const PILL_SUFFIX = 'pointer-events-none flex shrink-0 items-center pr-5 text-[16px] text-warm-gray';

/** Bo'lim: sarlavha + yig'ish/ochish (Billz'dagi "Asosiy parametrlar ^") */
function Collapsible({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className={CARD}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-5 py-5 text-left">
        <span className="text-[22px] font-bold text-ink">{title}</span>
        <ChevronDown size={24} className={`text-warm-gray transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="space-y-3 border-t border-ink/[0.06] p-4">{children}</div>}
    </section>
  );
}

/** Kulrang "tabletka" maydon; qiymat kiritilgach tepasida kichik nom ko'rinadi. */
function Pill({ label, error, note, children }: { label: string; error?: string; note?: string | null; children: React.ReactNode }) {
  return (
    <div>
      <div className={`flex h-14 items-stretch overflow-hidden rounded-2xl bg-ink/[0.045] focus-within:ring-2 ${error ? 'ring-2 ring-red-400/60' : 'focus-within:ring-rose/30'}`} title={label}>
        {children}
      </div>
      {error ? <p className="mt-1 px-2 text-xs text-red-700">{error}</p> : note ? <p className="mt-1 px-2 text-xs text-amber">{note}</p> : null}
    </div>
  );
}

function SwitchRow({ name, label, icon, on, onChange: setOn }: { name: string; label: string; icon: React.ReactNode; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex h-14 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-ink/[0.045] px-5">
      <span className="flex items-center gap-2.5 text-[16px] text-ink">
        <span className="text-warm-gray">{icon}</span>
        {label}
      </span>
      <input type="checkbox" name={name} checked={on} onChange={(e) => setOn(e.target.checked)} className="sr-only" />
      <span className={`inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors ${on ? 'bg-rose' : 'bg-ink/[0.16]'}`}>
        <span className={`block h-[27px] w-[27px] rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[20px]' : ''}`} />
      </span>
    </label>
  );
}
