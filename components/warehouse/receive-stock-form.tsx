'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Search, ImageOff, Trash2, PackagePlus } from 'lucide-react';
import { receiveStockBatchAction } from '@/lib/actions/warehouse';
import { BarcodeScannerModal } from '@/components/products/barcode-scanner-modal';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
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

  const filteredProducts = useMemo(() => {
    let result = products;
    if (brandFilter) result = result.filter((p) => p.brands?.name === brandFilter);
    if (categoryFilter) result = result.filter((p) => p.category_id === categoryFilter);
    if (searchTerm.trim()) {
      const tk = searchTokens(searchTerm);
      result = result.filter((p) => matchesTokens(tk, p.name_i18n?.uz, p.sku, (p as any).barcode));
    }
    return result.slice(0, 24);
  }, [products, brandFilter, categoryFilter, searchTerm]);

  // Mahsulot sahifasidagi «Qoldiq qo'shish» — shu mahsulot savatga avtomatik qo'shiladi.
  const preselectDone = useRef(false);
  useEffect(() => {
    if (preselectDone.current || !preselectProductId) return;
    preselectDone.current = true;
    const p = products.find((x) => x.id === preselectProductId);
    if (p) addToCart(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectProductId]);

  function addToCart(p: Product) {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === p.id);
      if (existing) {
        const currentQty = Number(existing.quantity);
        const safeQty = Number.isFinite(currentQty) ? currentQty : 0;
        return prev.map((l) => (l.productId === p.id ? { ...l, quantity: String(safeQty + 1) } : l));
      }
      return [
        ...prev,
        {
          productId: p.id,
          sku: p.sku,
          name: p.name_i18n?.uz ?? '',
          imageUrl: coverImages[p.id]?.url ?? null,
          quantity: '1',
          costPrice: String(p.cost_price ?? 0),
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
    const found = products.find((p) => p.barcode === code);
    if (found) {
      addToCart(found);
      showToast(`${found.name_i18n?.uz} — ${t('receive_cart_title')}`, 'success');
    } else {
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
        if (!isTypingField || products.some((p) => p.barcode === code)) {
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
              placeholder={t('search')}
              className="w-full rounded-lg border border-ink/10 bg-surface py-2 pl-9 pr-3 text-sm outline-none focus:border-rose"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-ink/10 bg-surface px-3 py-2 text-sm outline-none focus:border-rose"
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
            className="rounded-lg border border-ink/10 bg-surface px-3 py-2 text-sm outline-none focus:border-rose"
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
                  onClick={() => addToCart(p)}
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

      <div>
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
                className="w-full rounded border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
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
                className="w-full rounded border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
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
                        className="w-full rounded border border-ink/10 px-2 py-1 text-xs font-data outline-none focus:border-rose"
                      />
{canSeeCost && (<input
                        type="number"
                        min={0}
                        step="0.01"
                        value={line.costPrice}
                        onChange={(e) => updateCartLine(line.productId, { costPrice: e.target.value })}
                        placeholder={t('field_cost_price')}
                        className="w-full rounded border border-ink/10 px-2 py-1 text-xs font-data outline-none focus:border-rose"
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
                          className="w-full rounded border border-ink/10 px-2 py-1 text-xs outline-none focus:border-rose"
                        />
                        <input
                          type="text"
                          value={line.batchNumber}
                          onChange={(e) => updateCartLine(line.productId, { batchNumber: e.target.value })}
                          placeholder={t('batch_number')}
                          className="w-full rounded border border-ink/10 px-2 py-1 text-xs outline-none focus:border-rose"
                        />
                        <input
                          type="date"
                          value={line.manufactureDate}
                          onChange={(e) => updateCartLine(line.productId, { manufactureDate: e.target.value })}
                          className="w-full rounded border border-ink/10 px-2 py-1 text-xs font-data outline-none focus:border-rose"
                        />
                        <input
                          type="date"
                          value={line.expirationDate}
                          onChange={(e) => updateCartLine(line.productId, { expirationDate: e.target.value })}
                          className="w-full rounded border border-ink/10 px-2 py-1 text-xs font-data outline-none focus:border-rose"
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
    <button
      onClick={() => setIsCameraScannerOpen(true)}
      className="fixed inset-x-0 z-30 mx-auto flex w-fit items-center gap-2 rounded-full bg-rose px-5 py-3 text-sm font-medium text-white shadow-lg transition-transform active:scale-95 md:hidden"
      style={{ bottom: 'calc(5.5rem + max(env(safe-area-inset-bottom), 30px))' }}
    >
      <Search size={16} />
      {t('quick_search')}
    </button>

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
