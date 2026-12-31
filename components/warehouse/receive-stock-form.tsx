'use client';

import { matchesBarcode, isValidRetailBarcode } from '@/lib/utils/barcodes';
import { usePerms } from '@/lib/auth/perms-context';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Search, ImageOff, Trash2, PackagePlus } from 'lucide-react';
import { receiveStockBatchAction } from '@/lib/actions/warehouse';
import { BarcodeScannerModal } from '@/components/products/barcode-scanner-modal';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Card, CardContent } from '@/components/ui/card';
import { formatNumber } from '@/lib/utils/format';
import type { Option } from '@/components/products/form-fields';
import { matchesTokens, searchTokens } from '@/lib/search';

type Product = {
  id: string;
  sku: string;
  name_i18n: { uz: string };
  cost_price: number;
  barcode: string | null;
  category_id?: string | null;
  brands: { name: string } | null;
};

type CoverImage = { url: string; altText: string | null };

type CartLine = {
  productId: string;
  sku: string;
  name: string;
  imageUrl?: string | null;
  quantity: string;
  costPrice: string;
  lotNumber: string;
  batchNumber: string;
  manufactureDate: string;
  expirationDate: string;
  error?: string;
};

export function ReceiveStockForm({
  products,
  brands,
  categories,
  coverImages,
  warehouses,
  suppliers,
  preselectProductId,
}: {
  preselectProductId?: string;
  products: Product[];
  brands: Option[];
  categories: Option[];
  coverImages: Record<string, CoverImage>;
  warehouses: Option[];
  suppliers: Option[];
}) {
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();
  const { showToast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  // Tanlangan mahsulot uchun oyna: soni va (ixtiyoriy) yangi tannarx — keyin ro'yxatga qo'shiladi
  const [pending, setPending] = useState<Product | null>(null);
  const [pQty, setPQty] = useState('');
  const [pCost, setPCost] = useState('');
  const pQtyRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);

  function openPending(p: Product) {
    const line = cart.find((l) => l.productId === p.id);
    setPending(p);
    setPQty('');
    setPCost(line && Number(line.costPrice) !== Number(p.cost_price) ? line.costPrice : '');
    setTimeout(() => pQtyRef.current?.focus(), 80);
  }
  function confirmPending(e?: React.FormEvent) {
    e?.preventDefault();
    if (!pending) return;
    const n = Number(pQty.replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return showToast(t('quantity_invalid'), 'error');
    const c = pCost.trim() ? Number(pCost.replace(/\s/g, '').replace(',', '.')) : null;
    if (c != null && (!Number.isFinite(c) || c < 0)) return showToast(t('price_invalid'), 'error');
    addToCart(pending, n, c);
    showToast(`${pending.name_i18n?.uz} — ${t('qr_added')}`, 'success');
    setPending(null);
  }

  // ✅ TUZATILDI: standart ombor endi ro'yxatdagi BIRINCHISI emas, aynan
  // "Markaziy ombor" — chunki kassadagi (POS) sotuvlar har doim shu
  // ombordan yechiladi (filial → ombor bog'lanishi orqali). Agar "Markaziy
  // ombor" topilmasa, ro'yxatdagi birinchisiga tushiladi (zaxira variant).
  const defaultWarehouseId = warehouses.find((w) => w.name === 'Markaziy ombor')?.id ?? warehouses[0]?.id ?? '';
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId);
  const [supplierId, setSupplierId] = useState('');

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  // Variantli mahsulotning o'zi (asosiysi) omborga kirim qilinmaydi — kirim variantlarga
  const receivable = useMemo(() => products.filter((p) => !(p as any).is_variant_parent), [products]);
  const filteredProducts = useMemo(() => {
    let result = receivable;
    if (brandFilter) result = result.filter((p) => p.brands?.name === brandFilter);
    if (categoryFilter) result = result.filter((p) => p.category_id === categoryFilter);
    if (searchTerm.trim()) {
      const tk = searchTokens(searchTerm);
      result = result.filter((p) => matchesTokens(tk, p.name_i18n?.uz, p.sku, (p as any).barcode));
    }
    return result.slice(0, 24);
  }, [receivable, brandFilter, categoryFilter, searchTerm]);

  // Mahsulot sahifasidagi «Qoldiq qo'shish» — shu mahsulot savatga avtomatik qo'shiladi.
  const preselectDone = useRef(false);
  useEffect(() => {
    if (preselectDone.current || !preselectProductId) return;
    preselectDone.current = true;
    const p = products.find((x) => x.id === preselectProductId);
    if (p && (p as any).is_variant_parent) {
      // Asosiy mahsulot tanlangan bo'lsa — uning variantlarini ko'rsatamiz
      setSearchTerm(p.name_i18n?.uz ?? '');
    } else if (p) openPending(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectProductId]);

  function addToCart(p: Product, qty = 1, cost: number | null = null) {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === p.id);
      if (existing) {
        const currentQty = Number(existing.quantity);
        const safeQty = Number.isFinite(currentQty) ? currentQty : 0;
        return prev.map((l) =>
          l.productId === p.id ? { ...l, quantity: String(safeQty + qty), ...(cost != null ? { costPrice: String(cost) } : {}) } : l
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          sku: p.sku,
          name: p.name_i18n?.uz ?? '',
          imageUrl: coverImages[p.id]?.url ?? null,
          quantity: String(qty),
          costPrice: String(cost ?? p.cost_price ?? 0),
          lotNumber: '',
          batchNumber: '',
          manufactureDate: '',
          expirationDate: '',
        },
      ];
    });
  }

  function updateCartLine(productId: string, patch: Partial<CartLine>) {
    setCart((prev) =>
      prev.map((l) => (l.productId === productId ? { ...l, ...patch, error: undefined } : l))
    );
  }

  function removeCartLine(productId: string) {
    setCart((prev) => prev.filter((l) => l.productId !== productId));
  }

  // ✅ Shtrix-kod bo'yicha mahsulotni topib savatga qo'shadi — HAM fizik
  // USB/Bluetooth skaner (klaviatura emulyatsiyasi, pastga qarang), HAM
  // kamera orqali skanerlash (BarcodeScannerModal) shu bitta funksiyadan
  // foydalanadi, mantiq ikki joyda takrorlanmasin uchun.
  function handleScannedCode(code: string) {
    const found = receivable.find((p) => matchesBarcode(p as any, code));
    if (found) {
      openPending(found);
    } else if (isValidRetailBarcode(code.trim())) {
      // noto'g'ri o'qilgan kod (nazorat raqami mos emas) — jim o'tkazamiz
      showToast(t('barcode_scanned_not_found'), 'error');
    }
  }

  // ✅ Fizik shtrix-kod skaner — POS'dagi bilan bir xil mantiq: belgilar
  // 60ms dan tezroq ketma-ket kelsa, skaner deb hisoblanadi.
  useEffect(() => {
    let buffer = '';
    let lastTime = 0;

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const isTypingField =
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
      const now = Date.now();

      if (e.key === 'Enter' && buffer.length >= 4) {
        const code = buffer;
        buffer = '';
        if (!isTypingField || receivable.some((p) => matchesBarcode(p as any, code))) {
          handleScannedCode(code);
        }
        return;
      }

      if (isTypingField) return;

      if (now - lastTime > 60) buffer = '';
      lastTime = now;
      if (/^[a-zA-Z0-9]$/.test(e.key)) buffer += e.key;
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat mount'da ulanadi
  }, []);

  const totalCost = cart.reduce((sum, l) => sum + Number(l.quantity || 0) * Number(l.costPrice || 0), 0);

  async function handleReceiveAll() {
    setSubmitError(null);
    if (!warehouseId) {
      setSubmitError(t('product_warehouse_required'));
      return;
    }
    if (cart.length === 0) return;

    setIsSubmitting(true);
    setProgress({ done: 0, total: cart.length });

    const failedLines: CartLine[] = [];
    let successCount = 0;

    for (let i = 0; i < cart.length; i++) {
      const line = cart[i];
      const qty = Number(line.quantity);
      const cost = Number(line.costPrice);

      // ✅ Har bir qator MUSTAQIL tekshiriladi — bitta noto'g'ri qator
      // qolganlarini to'xtatib qo'ymaydi, faqat O'ZI o'tkazib
      // yuboriladi (xatosi bilan birga saqlanib qoladi).
      if (!Number.isFinite(qty) || qty <= 0) {
        failedLines.push({ ...line, error: t('quantity_invalid') });
        setProgress({ done: i + 1, total: cart.length });
        continue;
      }
      if (!Number.isFinite(cost) || cost < 0) {
        failedLines.push({ ...line, error: t('price_invalid') });
        setProgress({ done: i + 1, total: cart.length });
        continue;
      }

      try {
        await receiveStockBatchAction({
          productId: line.productId,
          warehouseId,
          quantity: qty,
          costPrice: cost,
          lotNumber: line.lotNumber || undefined,
          batchNumber: line.batchNumber || undefined,
          manufactureDate: line.manufactureDate || undefined,
          expirationDate: line.expirationDate || undefined,
          supplierId: supplierId || undefined,
          updateProductCost: canSeeCost && cost !== Number(products.find((p) => p.id === line.productId)?.cost_price ?? cost),
        });
        successCount += 1;
      } catch (e) {
        failedLines.push({ ...line, error: e instanceof Error ? e.message : t('error_occurred') });
      }
      setProgress({ done: i + 1, total: cart.length });
    }

    setIsSubmitting(false);
    setProgress(null);
    setCart(failedLines);

    if (successCount > 0) {
      showToast(`${successCount} ${t('receive_summary_success')}`, 'success');
    }
    if (failedLines.length > 0) {
      setSubmitError(`${failedLines.length} ${t('receive_summary_failed')}`);
    }
  }

  return (
    <>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="flex flex-wrap gap-3">
          <div className="relative max-w-xs flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const code = searchTerm.trim();
                const hit = receivable.find((p) => matchesBarcode(p as any, code)) ?? (filteredProducts.length === 1 ? filteredProducts[0] : undefined);
                if (hit) {
                  e.preventDefault();
                  openPending(hit);
                  setSearchTerm('');
                }
              }}
              placeholder={t('qr_scan_hint')}
              className="w-full rounded-xl border border-transparent bg-ink/[0.06] py-2.5 pl-9 pr-3 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            <option value="">{t('all_categories_filter')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            <option value="">{t('all_brands')}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {filteredProducts.length === 0 ? (
          <p className="py-8 text-center text-sm text-warm-gray">{t('no_products_match')}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filteredProducts.map((p) => {
              const cover = coverImages[p.id];
              const inCartQty = cart.find((l) => l.productId === p.id)?.quantity;
              return (
                <button
                  key={p.id}
                  onClick={() => openPending(p)}
                  className="group relative overflow-hidden rounded-lg border border-ink/10 bg-surface text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose hover:shadow-md"
                >
                  {inCartQty && (
                    <span className="absolute right-1.5 top-1.5 z-10 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose px-1 text-[11px] font-semibold text-white">
                      {inCartQty}
                    </span>
                  )}
                  <div className="aspect-square w-full bg-ink/5">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={cover.url}
                        alt={cover.altText ?? ''}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-warm-gray">
                        <ImageOff size={18} />
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="line-clamp-2 text-xs font-medium text-ink">{p.name_i18n?.uz}</p>
                    <p className="mt-1 font-data text-[11px] text-warm-gray">{p.sku}</p>
                    {p.brands?.name && <p className="mt-0.5 text-[11px] text-rose">{p.brands.name}</p>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div ref={cartRef}>
        <Card className="sticky top-6">
          <CardContent className="space-y-4 pt-6">
            <p className="flex items-center gap-2 font-medium">
              <PackagePlus size={17} className="text-rose" />
              {t('receive_cart_title')}
            </p>

            <div className="grid grid-cols-1 gap-2">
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
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
              >
                <option value="">{t('supplier_optional')}</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {cart.length === 0 ? (
              <p className="py-4 text-center text-sm text-warm-gray">{t('receive_cart_empty')}</p>
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto">
                {cart.map((line) => (
                  <div
                    key={line.productId}
                    className={`rounded-lg border p-2.5 ${line.error ? 'border-danger/40 bg-danger-soft/20' : 'border-ink/10'}`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-ink/10 bg-ink/5">
                        {line.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={line.imageUrl} alt={line.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-warm-gray">
                            <ImageOff size={12} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-ink">{line.name}</p>
                        <p className="font-data text-[10px] text-warm-gray">{line.sku}</p>
                      </div>
                      <button
                        onClick={() => removeCartLine(line.productId)}
                        aria-label={t('remove_from_cart')}
                        className="shrink-0 text-danger hover:opacity-70"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) => updateCartLine(line.productId, { quantity: e.target.value })}
                        placeholder={t('quantity')}
                        className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                      />
{canSeeCost && (<input
                        type="number"
                        min={0}
                        step="0.01"
                        value={line.costPrice}
                        onChange={(e) => updateCartLine(line.productId, { costPrice: e.target.value })}
                        placeholder={t('field_cost_price')}
                        className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                      />)}
                    </div>

                    {line.error && <p className="mt-1.5 text-[11px] text-danger">{line.error}</p>}

                    <button
                      onClick={() => setExpandedId((id) => (id === line.productId ? null : line.productId))}
                      className="mt-1.5 text-[11px] text-rose hover:underline"
                    >
                      {expandedId === line.productId ? '−' : '+'} {t('lot_number')}/{t('batch_number')}
                    </button>

                    {expandedId === line.productId && (
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={line.lotNumber}
                          onChange={(e) => updateCartLine(line.productId, { lotNumber: e.target.value })}
                          placeholder={t('lot_number')}
                          className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                        />
                        <input
                          type="text"
                          value={line.batchNumber}
                          onChange={(e) => updateCartLine(line.productId, { batchNumber: e.target.value })}
                          placeholder={t('batch_number')}
                          className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                        />
                        <input
                          type="date"
                          value={line.manufactureDate}
                          onChange={(e) => updateCartLine(line.productId, { manufactureDate: e.target.value })}
                          className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                        />
                        <input
                          type="date"
                          value={line.expirationDate}
                          onChange={(e) => updateCartLine(line.productId, { expirationDate: e.target.value })}
                          className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {cart.length > 0 && (
              <>
{canSeeCost && (<div className="flex items-center justify-between border-t border-ink/10 pt-3 text-sm font-medium">
                  <span>{t('total_cost_label')}</span>
                  <span className="font-data text-base">{formatNumber(totalCost)} {t('som')}</span>
                </div>)}

                {submitError && <p className="text-sm text-red-700">{submitError}</p>}
                {progress && (
                  <p className="text-xs text-warm-gray">
                    {t('receiving_progress')}: {progress.done}/{progress.total}
                  </p>
                )}

                <Button className="w-full" onClick={handleReceiveAll} disabled={isSubmitting}>
                  {isSubmitting ? t('receiving') : t('receive_all_button')}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
    {/* ✅ Billz uslubidagi suzuvchi "Tezkor qidiruv" tugmasi — product-explorer.tsx
        dagi bilan bir xil naqsh. Faqat mobil ekranda ko'rinadi. */}
    <div
      className="fixed inset-x-0 z-30 mx-auto flex w-fit items-center gap-2 md:hidden"
      style={{ bottom: 'calc(5.5rem + max(env(safe-area-inset-bottom), 30px))' }}
    >
      <button
        onClick={() => setIsCameraScannerOpen(true)}
        className="flex items-center gap-2 rounded-full bg-rose px-5 py-3 text-sm font-medium text-white shadow-lg transition-transform active:scale-95"
      >
        <Search size={16} />
        {t('quick_search')}
      </button>
      {cart.length > 0 && (
        <button
          onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white shadow-lg transition-transform active:scale-95"
        >
          <PackagePlus size={16} />
          {t('qr_list_bar').replace('{n}', String(cart.length))}
        </button>
      )}
    </div>

    <Modal isOpen={!!pending} onClose={() => setPending(null)} title={t('qr_title')} size="sm">
      {pending && (
        <form onSubmit={confirmPending} className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-ink/10 bg-ink/5">
              {coverImages[pending.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverImages[pending.id].url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-warm-gray">
                  <ImageOff size={16} />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="line-clamp-2 text-[15px] font-semibold text-ink">{pending.name_i18n?.uz}</p>
              <p className="font-data text-[12px] text-warm-gray">{pending.barcode || pending.sku}</p>
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('qr_qty')}</span>
            <input
              ref={pQtyRef}
              value={pQty}
              onChange={(e) => setPQty(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              className="h-12 w-full rounded-2xl border border-ink/10 bg-surface px-4 text-[17px] font-data outline-none focus:border-rose"
            />
          </label>
          {canSeeCost && (
            <label className="block">
              <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('qr_cost')}</span>
              <input
                value={pCost}
                onChange={(e) => setPCost(e.target.value)}
                inputMode="decimal"
                placeholder={formatNumber(Number(pending.cost_price ?? 0))}
                className="h-12 w-full rounded-2xl border border-ink/10 bg-surface px-4 text-[17px] font-data outline-none focus:border-rose"
              />
              <span className="mt-1 block text-[12.5px] text-warm-gray">{t('qr_cost_hint')}</span>
            </label>
          )}
          <Button type="submit" className="h-12 w-full text-[16px]">
            {t('qr_add_list')}
          </Button>
        </form>
      )}
    </Modal>

    <BarcodeScannerModal
      open={isCameraScannerOpen}
      onClose={() => setIsCameraScannerOpen(false)}
      title={t('quick_search')}
      onDetected={(code) => {
        setIsCameraScannerOpen(false);
        handleScannedCode(code);
      }}
    />
    </>
  );
}
