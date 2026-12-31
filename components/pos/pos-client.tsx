'use client';

import { matchesBarcode, isValidRetailBarcode } from '@/lib/utils/barcodes';
import { usePerms } from '@/lib/auth/perms-context';
import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useEffect, useMemo, useRef, useState, useTransition, useCallback } from 'react';
import { addCustomerByQrAction } from '@/lib/actions/customers';
import { useRouter } from 'next/navigation';
import { Search, Plus, Minus, X, ShoppingCart, ImageOff, Wallet, Trash2, Layers, LogOut, Percent, PauseCircle, Gift, CreditCard, Barcode } from 'lucide-react';
import { BarcodeScannerModal } from '@/components/products/barcode-scanner-modal';
import { openShiftAction, createPosSaleAction, closeShiftAction } from '@/lib/actions/pos';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { CustomerPicker } from '@/components/pos/customer-picker';
import { PosReceipt } from '@/components/pos/pos-receipt';
import { formatNumber } from '@/lib/utils/format';
import { MobilePos, type MobilePayment, type MobileSaleExtras } from '@/components/pos/mobile-pos';
import { playScanBeep, playScanError } from '@/lib/utils/beep';
import { matchesTokens, searchTokens } from '@/lib/search';

type Product = {
  id: string;
  sku: string;
  name_i18n: { uz: string };
  sale_price: number;
  wholesale_price?: number;
  barcode: string | null;
  extra_barcodes?: string[] | null;
  brand_id?: string | null;
  category_id?: string | null;
  coverImageUrl?: string | null;
  free_price?: boolean | null;
};

type Shift = {
  id: string;
  till_id: string;
  opening_cash: number;
  started_at: string;
} | null;

type CartLine = {
  productId: string;
  name: string;
  price: number;
  originalPrice: number;
  quantity: number;
  note?: string;
  imageUrl?: string | null;
  isWholesale?: boolean;
  salePrice: number;
  wholesalePrice: number;
};

type PaymentMethod = { id: string; code: string; display_name: string };
type SelectedCustomer = { id: string; fullName: string; phone: string; bonusBalance: number };
type FilterOption = { id: string; name: string };

type CompanyInfo = {
  name: string | null;
  address: string | null;
  phone: string | null;
  taxId: string | null;
  legalEntityInfo: string | null;
  qrContent: string | null;
  footerText: string | null;
};

export function PosClient({
  tillId,
  initialShift,
  products,
  paymentMethods,
  cashierName,
  company,
  brands,
  categories,
  frequentProductIds,
  stock: initialStock,
}: {
  tillId: string;
  initialShift: Shift;
  products: Product[];
  paymentMethods: PaymentMethod[];
  cashierName: string;
  company: CompanyInfo;
  brands: FilterOption[];
  categories: FilterOption[];
  frequentProductIds: string[];
  /** Shu kassa omboridagi mavjud qoldiq (product_id → dona); berilmasa cheklanmaydi */
  stock?: Record<string, number>;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const { canWholesale, canManageShift } = usePerms();
  const [isPending, startTransition] = useTransition();

  const [shift, setShift] = useState<Shift>(initialShift);
  const [openingCash, setOpeningCash] = useState('');

  const [cart, setCart] = useState<CartLine[]>([]);
  // Ombordagi qoldiq: savatga qoldiqdan ko'p qo'shib bo'lmaydi
  const [stock, setStock] = useState<Record<string, number> | undefined>(initialStock);
  useEffect(() => setStock(initialStock), [initialStock]);
  const bundleIds = useMemo(() => new Set(products.filter((p: any) => p.is_bundle).map((p) => p.id)), [products]);
  function maxQty(productId: string): number {
    if (!stock || bundleIds.has(productId)) return Infinity;
    return Math.max(0, Number(stock[productId] ?? 0));
  }
  function stockToast(max: number) {
    showToast(max <= 0 ? "Omborda qolmagan!" : `Omborda faqat ${formatNumber(max)} ta bor!`, 'alert');
  }
  // Qidiruv matni ekran qulflanib sahifa qayta yuklansa ham saqlanib qoladi
  const [search, setSearchState] = useState('');
  useEffect(() => {
    try {
      const s = sessionStorage.getItem('merko:pos:search');
      if (s) setSearchState(s);
    } catch {
      /* jim */
    }
  }, []);
  const setSearch = useCallback((v: string) => {
    setSearchState(v);
    try {
      if (v) sessionStorage.setItem('merko:pos:search', v);
      else sessionStorage.removeItem('merko:pos:search');
    } catch {
      /* jim */
    }
  }, []);
  const [error, setError] = useState<string | null>(null);
  // Internet yo'q — sotuv qilinmaydi (keyinchalik internetsiz rejim qo'shiladi)
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const upd = () => setOffline(!navigator.onLine);
    upd();
    window.addEventListener('online', upd);
    window.addEventListener('offline', upd);
    return () => {
      window.removeEventListener('online', upd);
      window.removeEventListener('offline', upd);
    };
  }, []);
  const [receipt, setReceipt] = useState<{
    orderNumber: string;
    createdAt: string;
    customerName?: string | null;
    items: { name: string; quantity: number; price: number; subtotal: number }[];
    subtotal: number;
    discount: number;
    total: number;
    payments: { label: string; code: string; amount: number }[];
  } | null>(null);
  const [customer, setCustomer] = useState<SelectedCustomer | null>(null);
  const [paymentType, setPaymentType] = useState(paymentMethods[0]?.code ?? 'naqd');

  // ✅ Chegirma — foiz yoki summada, Billz uslubidagi tayyor foizlar bilan.
  const [discountMode, setDiscountMode] = useState<'percent' | 'amount'>('percent');
  const [discountValue, setDiscountValue] = useState('');
  // So'mda chegirma: kiritilgan summa — mijoz to'laydigan summa. Shu payt savat summasi eslab qolinadi,
  // chegirma = o'sha summa − kiritilgan; keyin qo'shilgan mahsulotlar to'liq narxda qo'shiladi.
  const [amountBase, setAmountBase] = useState(0);
  const [bonusToUse, setBonusToUse] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [mobilePending, setMobilePending] = useState(false);
  // Bitta savdo uchun bitta kalit: tugma ikki marta bosilsa yoki internet
  // uzilib qayta yuborilsa ham baza sotuvni IKKINCHI marta yozmaydi
  // (mahsulot ikki marta kamayib ketmasligi uchun). Muvaffaqiyatdan keyin yangilanadi.
  const saleKeyRef = useRef<string | null>(null);
  const saleKey = () => (saleKeyRef.current ??= crypto.randomUUID());
  const saleInFlight = useRef(false);

  const [splitMode, setSplitMode] = useState(false);
  const [splits, setSplits] = useState<{ type: string; amount: string }[]>([]);
  const [splitType, setSplitType] = useState(paymentMethods[0]?.code ?? 'naqd');
  const [splitAmount, setSplitAmount] = useState('');

  const [isCloseShiftOpen, setIsCloseShiftOpen] = useState(false);
  const [closingCash, setClosingCash] = useState('');
  const [closeShiftResult, setCloseShiftResult] = useState<{ expectedCash: number; difference: number } | null>(
    null
  );
  const [closeShiftError, setCloseShiftError] = useState<string | null>(null);
  const [isClosingShift, setIsClosingShift] = useState(false);

  // ✅ Brend/kategoriya bo'yicha tez filtr
  const [brandFilter, setBrandFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [isWholesaleMode, setIsWholesaleMode] = useState(false);

  // ✅ Kutish ro'yxati (Hold) — savatni vaqtincha yon qo'yish
  const [heldSales, setHeldSales] = useState<
    { id: string; cart: CartLine[]; customer: SelectedCustomer | null; discountValue: string }[]
  >([]);

  // ✅ Savat boshqa bo'limga o'tib qaytganda yo'qolmasin — shu qurilmada (kassa bo'yicha) saqlanadi.
  const draftKey = `merko:pos:draft:${tillId}`;
  const draftLoaded = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Date.now() - (d.at ?? 0) < 3 * 86400e3) {
          if (Array.isArray(d.cart)) setCart(d.cart);
          if (d.customer) setCustomer(d.customer);
          if (d.discountMode === 'percent' || d.discountMode === 'amount') setDiscountMode(d.discountMode);
          if (typeof d.discountValue === 'string') setDiscountValue(d.discountValue);
          if (typeof d.amountBase === 'number') setAmountBase(d.amountBase);
          if (Array.isArray(d.held)) setHeldSales(d.held);
          if (typeof d.wholesale === 'boolean') setIsWholesaleMode(d.wholesale);
        }
      }
    } catch {
      /* saqlanmagan bo'lsa — bo'sh savat */
    }
    draftLoaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat birinchi ochilishda
  }, []);
  useEffect(() => {
    if (!draftLoaded.current) return;
    try {
      if (cart.length === 0 && heldSales.length === 0 && !customer) localStorage.removeItem(draftKey);
      else
        localStorage.setItem(
          draftKey,
          JSON.stringify({ at: Date.now(), cart, customer, discountMode, discountValue, amountBase, held: heldSales, wholesale: isWholesaleMode })
        );
    } catch {
      /* xotira to'la yoki ruxsat yo'q — jim */
    }
  }, [draftKey, cart, customer, discountMode, discountValue, amountBase, heldSales, isWholesaleMode]);

  // ✅ Naqd to'lovda qaytim kalkulyatori
  const [tenderedAmount, setTenderedAmount] = useState('');
  const [allowDebt, setAllowDebt] = useState(false);
  const [paidAmount, setPaidAmount] = useState('');
  const [noteEditingId, setNoteEditingId] = useState<string | null>(null);

  // ✅ Shtrix-kod skaner — USB skaner klaviatura sifatida ishlaydi:
  // juda tez ketma-ket belgi kiritadi, oxirida Enter bosadi. Inson
  // qo'lda yozishi ancha sekinroq bo'lgani uchun, belgilar orasidagi
  // vaqtga qarab ajratamiz.
  const [scanBuffer, setScanBuffer] = useState('');

  const filteredProducts = useMemo(() => {
    let result = products;
    if (brandFilter) result = result.filter((p) => p.brand_id === brandFilter);
    if (categoryFilter) result = result.filter((p) => p.category_id === categoryFilter);
    if (search) {
      const tk = searchTokens(search);
      const q = search.trim().toLowerCase();
      result = result.filter((p) => matchesTokens(tk, p.name_i18n.uz, p.sku, p.barcode, ...(p.extra_barcodes ?? [])));
      // Omborda qolmagan mahsulotlar qidiruvda chiqmaydi (shtrix-kod/SKU aniq yozilsa — chiqadi, bosilsa «Omborda qolmagan!» deydi)
      result = result.filter((p) => maxQty(p.id) > 0 || p.sku.toLowerCase() === q || p.barcode?.toLowerCase() === q || (p.extra_barcodes ?? []).some((b) => b.toLowerCase() === q));
    } else if (brandFilter || categoryFilter) {
      result = result.filter((p) => maxQty(p.id) > 0);
    }
    return result.slice(0, 24);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, search, brandFilter, categoryFilter, stock]);

  // ✅ "Tez-tez sotiladi" — faqat qidiruv/filtr FAOL BO'LMAGANDA
  // ko'rsatiladi (aks holda foydalanuvchi natijasini chalkashtirib
  // yuboradi).
  const frequentProducts = useMemo(() => {
    if (search || brandFilter || categoryFilter) return [];
    return frequentProductIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
  }, [products, frequentProductIds, search, brandFilter, categoryFilter]);

  const subtotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discountPercent = discountMode === 'percent' ? Math.min(Math.max(Number(discountValue) || 0, 0), 100) : 0;
  const discountAmountFixed =
    discountMode === 'amount' && discountValue !== '' ? Math.max(amountBase - (Number(discountValue) || 0), 0) : 0;
  const discountAmount =
    discountMode === 'percent'
      ? Math.round(subtotal * (discountPercent / 100) * 100) / 100
      : Math.min(discountAmountFixed, subtotal);
  const afterDiscount = Math.round((subtotal - discountAmount) * 100) / 100;

  // ✅ Bonus ishlatish — mijoz balansidan OSHIB KETMAYDI va SUMMADAN
  // (chegirmadan keyingi) ham OSHIB KETMAYDI (backend ham qayta
  // tekshiradi, bu yerda — foydalanuvchiga darhol ko'rsatish uchun).
  const maxBonusUsable = Math.min(customer?.bonusBalance ?? 0, afterDiscount);
  const bonusUsed = Math.min(Math.max(Number(bonusToUse) || 0, 0), maxBonusUsable);
  const total = Math.round((afterDiscount - bonusUsed) * 100) / 100;
  const splitsTotal = splits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const remaining = Math.round((total - splitsTotal) * 100) / 100;

  // ✅ Qarzga qoldirish — yakka to'lov rejimida, agar "Qarzga
  // qoldirish" yoqilgan bo'lsa, to'langan summa umumiy summadan
  // OZ bo'lishi mumkin (qolgani mijoz qarziga yoziladi).
  const singlePayAmount =
    allowDebt && paidAmount !== ''
      ? Math.min(Math.max(Number(paidAmount) || 0, 0), total)
      : total;
  const singleModeDebt = Math.round((total - singlePayAmount) * 100) / 100;

  // ✅ Qaytim kalkulyatori — faqat yagona naqd to'lovda ma'noga ega
  const changeDue =
    !splitMode && !allowDebt && paymentType === 'naqd' && tenderedAmount
      ? Math.round((Number(tenderedAmount) - total) * 100) / 100
      : null;

  useEffect(() => {
    if (splitMode) {
      setSplitAmount(remaining > 0 ? String(remaining) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, splitMode]);

  function addSplitLine() {
    if (remaining <= 0) return;
    const amt = Math.min(Number(splitAmount), remaining);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setSplits((prev) => [...prev, { type: splitType, amount: String(amt) }]);
    setSplitAmount('');
  }

  function removeSplitLine(index: number) {
    setSplits((prev) => prev.filter((_, i) => i !== index));
  }

  // ✅ Ulgurji rejimni almashtirish — SAVATDAGI barcha qatorlarni ham
  // qayta hisoblaydi (faqat keyingi qo'shiladigan mahsulotlar emas).
  // Qo'lda narxi o'zgartirilgan qatorlarga tegilmaydi — chunki kassir
  // ataylab boshqa narx qo'ygan bo'lishi mumkin.
  function toggleWholesaleMode() {
    const next = !isWholesaleMode;
    setIsWholesaleMode(next);
    setCart((prev) =>
      prev.map((l) => {
        // Qo'lda tahrirlangan qatorga tegilmaydi — hozirgi narx
        // savdo/ulgurji narxning HECH biriga teng bo'lmasa, demak
        // kassir o'zi ataylab boshqacha narx qo'ygan.
        const wasManuallyEdited = l.price !== l.salePrice && l.price !== l.wholesalePrice;
        if (wasManuallyEdited) return l;
        const useWholesale = next && l.wholesalePrice > 0;
        const newPrice = useWholesale ? l.wholesalePrice : l.salePrice;
        return { ...l, price: newPrice, originalPrice: newPrice, isWholesale: useWholesale };
      })
    );
  }

  /** Savatga qo'shadi; omborda yetmasa — qo'shmaydi va false qaytaradi */
  function addToCart(p: Product, manualPrice?: number): boolean {
    // Narx so'ralmaydi: narxi 0 bo'lsa — 0 so'mda uriladi; kerak bo'lsa savatda bosib narx/chegirma qo'yiladi.
    const salePrice = Number(p.sale_price);
    const wholesalePrice = Number(p.wholesale_price ?? 0);
    const useWholesale = isWholesaleMode && wholesalePrice > 0;
    const price = manualPrice ?? (useWholesale ? wholesalePrice : salePrice);
    const max = maxQty(p.id);
    const inCart = cart.find((l) => l.productId === p.id)?.quantity ?? 0;
    if (inCart + 1 > max) {
      stockToast(max);
      return false;
    }
    setCart((prev) => {
      // Oxirgi qo'shilgan mahsulot savatning tepasida turadi (qayta qo'shilsa ham tepaga ko'tariladi)
      const existing = prev.find((l) => l.productId === p.id);
      if (existing) {
        return [{ ...existing, quantity: existing.quantity + 1 }, ...prev.filter((l) => l.productId !== p.id)];
      }
      return [
        {
          productId: p.id,
          name: p.name_i18n.uz,
          price,
          originalPrice: manualPrice !== undefined ? -1 : price,
          quantity: 1,
          imageUrl: p.coverImageUrl,
          isWholesale: useWholesale,
          salePrice,
          wholesalePrice,
        },
        ...prev,
      ];
    });
    return true;
  }

  /** Savatdagi qatorga qo'lda narx (chegirma): asl narx saqlanib qoladi */
  function setLinePrice(productId: string, price: number) {
    setCart((prev) =>
      prev.map((l) =>
        l.productId === productId
          ? { ...l, price: Math.max(Math.round(price * 100) / 100, 0), originalPrice: l.originalPrice === -1 ? l.salePrice : l.originalPrice }
          : l
      )
    );
  }

  function setDiscount(mode: 'percent' | 'amount', value: string) {
    setDiscountMode(mode);
    setDiscountValue(value);
    if (mode === 'amount') setAmountBase(cart.reduce((sum, line) => sum + line.price * line.quantity, 0));
  }

  function updateQuantity(productId: string, quantity: number) {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((l) => l.productId !== productId));
      return;
    }
    const max = maxQty(productId);
    if (quantity > max) {
      stockToast(max);
      quantity = max;
      if (quantity <= 0) {
        setCart((prev) => prev.filter((l) => l.productId !== productId));
        return;
      }
    }
    setCart((prev) => prev.map((l) => (l.productId === productId ? { ...l, quantity } : l)));
  }

  function updatePrice(productId: string, value: string) {
    const price = Number(value);
    setCart((prev) =>
      prev.map((l) => (l.productId === productId ? { ...l, price: Number.isFinite(price) ? price : 0 } : l))
    );
  }

  function updateNote(productId: string, note: string) {
    setCart((prev) => prev.map((l) => (l.productId === productId ? { ...l, note } : l)));
  }

  // ✅ YANGI: mobil "Skaner" tugmasi — qurilma kamerasi orqali
  // shtrix-kod/QR-kodni o'qiydi (fizik USB skanerdan mustaqil,
  // yuqoridagi klaviatura-emulyatsiya tinglagichiga qo'shimcha).
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  // Kamera bilan skanerlanganda tepada chiqadigan karta (oxirgi qo'shilgan mahsulot).
  const [scanCard, setScanCard] = useState<{ product: Product; key: number } | null>(null);

  // ✅ Kamera oynasi ENDI uzluksiz rejimda ishlaydi (continuous — pastga
  // qarang) — har bir mahsulotdan keyin YOPILMAYDI, foydalanuvchi bir
  // nechta mahsulotni ketma-ket, tugmani qayta bosmasdan skanerlayveradi.
  // Faqat qo'lda "Yopish" bosilganda (yoki mahsulot topilmasa ham) kamera
  // ochiq qolib, keyingi skanerlashni kutadi.
  // Mijozning Merko QR kodi (botdan) — mijozni ro'yxatga qo'shib, savdoga biriktiradi.
  async function applyCustomerQr(code: string) {
    const r = await addCustomerByQrAction(code);
    if ('error' in r) {
      showToast(r.error, 'error');
      return;
    }
    setCustomer({ id: r.customer.id, fullName: r.customer.full_name, phone: r.customer.phone, bonusBalance: r.customer.bonus_balance });
    showToast((r.created ? t('pos_new_customer_added') : t('pos_customer_picked')).replace('{name}', r.customer.full_name), 'success');
  }

  const applyCustomerQrRef = useRef(applyCustomerQr);
  applyCustomerQrRef.current = applyCustomerQr;

  const lastScanOk = useRef(0);
  function handleCameraScan(code: string) {
    const trimmed = code.trim();
    if (trimmed.startsWith('MERKO-C:')) {
      void applyCustomerQr(trimmed);
      return;
    }
    const found = products.find((p) => matchesBarcode(p, trimmed) || p.sku === trimmed);
    if (found) {
      lastScanOk.current = Date.now();
      if (!addToCart(found)) {
        playScanError(); // omborda qolmagan — stockToast xabar beradi
        return;
      }
      playScanBeep();
      // Kamera ochiq bo'lsa — tepada Billz'dagidek karta (+1 / o'chirish), aks holda oddiy xabar.
      if (isCameraScannerOpen) setScanCard({ product: found, key: Date.now() });
      else showToast(found.name_i18n.uz, 'success');
    } else {
      // Kamera ba'zan kodni noto'g'ri o'qiydi (nazorat raqami mos kelmaydi) yoki tovar topilgandan keyin
      // qutidagi boshqa chiziqni ilib oladi — bunday holda «topilmadi» deb chalg'itmaymiz.
      if (!isValidRetailBarcode(trimmed) || Date.now() - lastScanOk.current < 2500) return;
      playScanError();
      showToast(t('barcode_scanned_not_found'), 'alert');
    }
  }

  // ✅ Shtrix-kod skaner: belgilar 60ms dan tezroq ketma-ket kelsa —
  // skaner deb hisoblanadi (inson bunchalik tez yoza olmaydi). Enter
  // kelganda bufferni mahsulot shtrix-kodi bilan solishtiramiz.
  useEffect(() => {
    let buffer = '';
    let lastTime = 0;

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const isTypingField = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
      const now = Date.now();

      if (e.key === 'Enter' && buffer.length >= 4) {
        const code = buffer;
        buffer = '';
        if (code.startsWith('MERKO-C:')) {
          void applyCustomerQrRef.current(code);
          return;
        }
        const found = products.find((p) => matchesBarcode(p, code));
        if (found) {
          if (addToCart(found)) {
            playScanBeep();
            showToast(found.name_i18n.uz, 'success');
          } else playScanError(); // omborda qolmagan — stockToast o'zi xabar beradi
        } else if (!isTypingField) {
          playScanError();
          showToast(t('barcode_scanned_not_found'), 'alert');
        }
        return;
      }

      if (isTypingField) return; // qidiruv/boshqa maydonlarda qo'lda yozishga xalaqit bermaslik

      if (now - lastTime > 60) buffer = '';
      lastTime = now;
      if (/^[a-zA-Z0-9:-]$/.test(e.key)) buffer += e.key;
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat mount'da ulanadi, `products` ro'yxati ushbu sessiya davomida barqaror
  }, []);

  function handleHoldSale() {
    if (cart.length === 0) return;
    setHeldSales((prev) => [...prev, { id: crypto.randomUUID(), cart, customer, discountValue }]);
    setCart([]);
    setCustomer(null);
    setDiscountValue('');
    setBonusToUse('');
    setAllowDebt(false);
    setPaidAmount('');
    showToast(t('hold_sale'), 'success');
  }

  function handleRestoreHeldSale(id: string) {
    const held = heldSales.find((h) => h.id === id);
    if (!held) return;
    setCart(held.cart);
    setCustomer(held.customer);
    setDiscountValue(held.discountValue);
    setAmountBase(held.cart.reduce((sum, l) => sum + l.price * l.quantity, 0));
    setHeldSales((prev) => prev.filter((h) => h.id !== id));
  }

  function handleOpenShift() {
    setError(null);
    const cash = Number(openingCash);
    if (!Number.isFinite(cash) || cash < 0) {
      setError(t('pos_invalid_cash'));
      return;
    }

    startTransition(async () => {
      try {
        const shiftId = await openShiftAction({ tillId, openingCash: cash });
        setShift({ id: shiftId as unknown as string, till_id: tillId, opening_cash: cash, started_at: new Date().toISOString() });
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : t('pos_shift_open_error'));
      }
    });
  }

  function handleCheckout() {
    if (!shift || cart.length === 0 || isPending || saleInFlight.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      playScanError();
      showToast('Internetga ulaning!', 'alert');
      return;
    }
    // ✅ Qarzga qoldirish yoqilgan bo'lsa, qoldiq summaga (split
    // rejimida) checkout bloklanmaydi — lekin mijoz TANLANGAN
    // bo'lishi SHART (backend ham buni qayta tekshiradi).
    if (splitMode && Math.abs(remaining) > 0.01 && !allowDebt) return;
    if ((splitMode ? remaining > 0.01 : singleModeDebt > 0.01) && allowDebt && !customer) {
      setError(t('debt_requires_customer'));
      return;
    }
    setError(null);

    const payments = splitMode
      ? splits.map((s) => ({ payment_type: s.type as any, amount: Number(s.amount) }))
      : [{ payment_type: paymentType as any, amount: singlePayAmount }];
    // 0 so'mlik to'lov yozilmaydi (bepul/0 narxli mahsulotlar)
    const paymentsNonZero = payments.filter((p) => Number(p.amount) > 0);

    startTransition(async () => {
      try {
        const result = await createPosSaleAction({
          clientGeneratedId: saleKey(),
          tillId,
          shiftId: shift.id,
          items: cart.map((l) => ({
            product_id: l.productId,
            quantity: l.quantity,
            price: l.price !== l.originalPrice || l.isWholesale ? l.price : undefined,
            note: l.note || undefined,
          })),
          payments: paymentsNonZero,
          customerId: customer?.id,
          discountPercent: discountMode === 'percent' && discountPercent > 0 ? discountPercent : undefined,
          discountAmount: discountMode === 'amount' && discountAmountFixed > 0 ? discountAmountFixed : undefined,
          bonusRedeemAmount: bonusUsed > 0 ? bonusUsed : undefined,
        });
        if ('error' in result) throw new Error(result.error);
        setReceipt({
          orderNumber: result.out_order_number,
          createdAt: new Date().toISOString(),
          customerName: customer?.fullName,
          items: cart.map((l) => ({
            name: l.name,
            quantity: l.quantity,
            price: l.price,
            subtotal: l.price * l.quantity,
          })),
          subtotal,
          discount: discountAmount + bonusUsed,
          total: result.out_total_amount,
          payments: payments.map((p) => ({
            label: paymentMethods.find((pm) => pm.code === p.payment_type)?.display_name ?? p.payment_type,
            code: p.payment_type,
            amount: p.amount,
          })),
        });
        saleKeyRef.current = null;
        setCart([]);
        setCustomer(null);
        setSplits([]);
        setSplitMode(false);
        setDiscountValue('');
        setTenderedAmount('');
        setBonusToUse('');
        setAllowDebt(false);
        setPaidAmount('');
        showToast(`${t('pos_receipt_label')} №${result.out_order_number} ${t('pos_receipt_created')}`, 'success');
        for (const r of result.loyaltyRewards ?? []) {
          showToast(`${t('pos_loyalty_reward').replace('{card}', r.name)}${r.bonus > 0 ? ` (+${formatNumber(r.bonus)})` : ''}${r.note ? ` — ${r.note}` : ''}`, 'success');
        }
        router.refresh();
      } catch (e) {
        const message = e instanceof Error ? e.message : t('pos_sale_error');
        setError(message);
        showToast(message, 'error');
      }
    });
  }

  // Telefon oqimi uchun: to'lovlar tayyor holda keladi (Tranzaksiya oynasidan).
  async function submitMobileSale(payments: MobilePayment[], extras: MobileSaleExtras = {}): Promise<boolean> {
    if (!shift || cart.length === 0) return false;
    const paidSum = payments.reduce((sum, p) => sum + p.amount, 0);
    if (total - paidSum > 0.01 && !customer) {
      setError(t('debt_requires_customer'));
      return false;
    }
    if (saleInFlight.current) return false;
    saleInFlight.current = true;
    setError(null);
    setMobilePending(true);
    try {
      const result = await createPosSaleAction({
        clientGeneratedId: saleKey(),
        tillId,
        shiftId: shift.id,
        items: cart.map((l) => ({
          product_id: l.productId,
          quantity: l.quantity,
          price: l.price !== l.originalPrice || l.isWholesale ? l.price : undefined,
          note: l.note || undefined,
        })),
        payments,
        customerId: customer?.id,
        discountPercent: discountMode === 'percent' && discountPercent > 0 ? discountPercent : undefined,
        discountAmount: discountMode === 'amount' && discountAmountFixed > 0 ? discountAmountFixed : undefined,
        bonusRedeemAmount: bonusUsed > 0 ? bonusUsed : undefined,
        promoCode: promoCode || undefined,
        sellerId: extras.sellerId,
        comment: extras.comment,
      });
      if ('error' in result) throw new Error(result.error);
      setReceipt({
        orderNumber: result.out_order_number,
        createdAt: new Date().toISOString(),
        customerName: customer?.fullName,
        items: cart.map((l) => ({ name: l.name, quantity: l.quantity, price: l.price, subtotal: l.price * l.quantity })),
        subtotal,
        discount: discountAmount + bonusUsed,
        total: result.out_total_amount,
        payments: payments.map((p) => ({
          label: paymentMethods.find((pm) => pm.code === p.payment_type)?.display_name ?? p.payment_type,
          code: p.payment_type,
          amount: p.amount,
        })),
      });
      saleKeyRef.current = null;
      setCart([]);
      setCustomer(null);
      setDiscountValue('');
      setBonusToUse('');
      setPromoCode('');
      showToast(`${t('pos_receipt_label')} №${result.out_order_number} ${t('pos_receipt_created')}`, 'success');
      for (const r of result.loyaltyRewards ?? []) {
        showToast(`${t('pos_loyalty_reward').replace('{card}', r.name)}${r.bonus > 0 ? ` (+${formatNumber(r.bonus)})` : ''}${r.note ? ` — ${r.note}` : ''}`, 'success');
      }
      router.refresh();
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : t('pos_sale_error');
      setError(message);
      showToast(message, 'error');
      return false;
    } finally {
      setMobilePending(false);
      saleInFlight.current = false;
    }
  }

  async function closeShiftWithCash(cash: number) {
    if (!shift) return;
    try {
      const result: any = await closeShiftAction({ shiftId: shift.id, closingCash: cash });
      setCloseShiftResult({ expectedCash: Number(result.out_expected_cash), difference: Number(result.out_difference) });
      showToast(t('shift_closed_success'), 'success');
      setShift(null);
      setCart([]);
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    }
  }

  async function handleCloseShift() {
    if (!shift) return;
    setCloseShiftError(null);
    const cash = Number(closingCash);
    if (!Number.isFinite(cash) || cash < 0) {
      setCloseShiftError(t('pos_invalid_cash'));
      return;
    }
    if (!await confirmDialog(t('confirm_close_shift'))) return;

    setIsClosingShift(true);
    startTransition(async () => {
      try {
        const result: any = await closeShiftAction({ shiftId: shift.id, closingCash: cash });
        setCloseShiftResult({
          expectedCash: Number(result.out_expected_cash),
          difference: Number(result.out_difference),
        });
        showToast(t('shift_closed_success'), 'success');
        setShift(null);
        setCart([]);
        setIsCloseShiftOpen(false);
        setClosingCash('');
        router.refresh();
      } catch (e) {
        setCloseShiftError(e instanceof Error ? e.message : t('error_occurred'));
      } finally {
        setIsClosingShift(false);
      }
    });
  }

  if (!shift) {
    return (
      <div className="mx-auto max-w-sm animate-fade-in space-y-4">
        {closeShiftResult && (
          <Card className="border-sage/30 bg-sage-soft/40 p-4">
            <p className="mb-2 text-sm font-medium text-sage">{t('shift_closed_success')}</p>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-warm-gray">{t('expected_col')}</span>
                <span className="font-data">{formatNumber(closeShiftResult.expectedCash)} {t('som')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-warm-gray">{t('difference_label')}</span>
                <span className={`font-data font-medium ${closeShiftResult.difference === 0 ? 'text-sage' : 'text-amber'}`}>
                  {formatNumber(closeShiftResult.difference)} {t('som')}
                </span>
              </div>
            </div>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet size={18} className="text-rose" />
              {t('pos_open_shift_title')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!canManageShift ? (
              <p className="rounded-xl bg-amber-soft px-4 py-3 text-sm text-amber">{t('pos_no_shift_perm')}</p>
            ) : (
            <>
            <p className="text-sm text-warm-gray">{t('pos_open_shift_desc')}</p>
            <input
              type="number"
              min={0}
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder={t('pos_opening_cash_placeholder')}
              className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
            {error && <p className="text-sm text-danger">{error}</p>}
            <Button onClick={handleOpenShift} disabled={isPending} className="w-full">
              {isPending ? t('pos_opening') : t('pos_open_shift_button')}
            </Button>
            </>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <>
    {offline && (
      <div className="fixed inset-x-0 top-0 z-[150] flex justify-center px-3 pt-[calc(env(safe-area-inset-top)+10px)] print:hidden">
        <div className="flex w-full max-w-md items-center gap-3 rounded-[22px] bg-danger px-4 py-3 text-white shadow-[0_10px_30px_rgba(220,38,38,0.35)]">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[16px] font-extrabold text-danger">!</span>
          <span className="text-[14px] font-semibold leading-snug">Internetga ulaning — internetsiz sotuv qilib bo&apos;lmaydi</span>
        </div>
      </div>
    )}
    <MobilePos
      cart={cart.map((l) => {
        const p = products.find((x) => x.id === l.productId);
        return { ...l, barcode: p?.barcode ?? null, sku: p?.sku, basePrice: l.isWholesale ? l.wholesalePrice : l.salePrice };
      })}
      onLinePrice={setLinePrice}
      products={products}
      wholesale={isWholesaleMode}
      search={search}
      onSearch={setSearch}
      onAdd={(p) => addToCart(p as Product)}
      available={maxQty}
      onQty={updateQuantity}
      onClearCart={() => setCart([])}
      onOpenScanner={() => setIsCameraScannerOpen(true)}
      paymentMethods={paymentMethods}
      cashierName={cashierName}
      customer={customer}
      onCustomer={(c) => {
        setCustomer(c);
        setBonusToUse('');
      }}
      discountMode={discountMode}
      discountValue={discountValue}
      onDiscount={setDiscount}
      discountAmount={discountAmount}
      bonusBalance={customer?.bonusBalance ?? 0}
      bonusUsed={bonusUsed}
      bonusToUse={bonusToUse}
      onBonus={setBonusToUse}
      promoCode={promoCode}
      onPromo={setPromoCode}
      subtotal={subtotal}
      total={total}
      isPending={mobilePending}
      error={error}
      onSubmit={submitMobileSale}
      heldSales={heldSales.map((h) => ({
        id: h.id,
        count: h.cart.reduce((sum, l) => sum + l.quantity, 0),
        label: h.customer?.fullName ?? h.cart[0]?.name ?? t('pos_cart'),
      }))}
      onHold={handleHoldSale}
      onRestoreHeld={handleRestoreHeldSale}
      onToggleWholesale={toggleWholesaleMode}
      onCloseShift={closeShiftWithCash}
      canManageShift={!!canManageShift}
    />
    <div className="hidden grid-cols-1 gap-6 animate-fade-in md:grid lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('pos_search_placeholder')}
            className="w-full rounded-2xl border border-ink/10 bg-surface py-3.5 pl-11 pr-4 text-[15px] outline-none transition-colors focus:border-rose focus:ring-4 focus:ring-rose-soft/50"
            autoFocus
          />
        </div>

        <div className="hidden flex-wrap gap-1.5 md:flex">
          {brands.length > 0 && (
            <select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="rounded-full border border-ink/10 bg-surface px-3 py-1.5 text-xs font-medium outline-none focus:border-rose"
            >
              <option value="">{t('all_brands_filter')}</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          {categories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-full border border-ink/10 bg-surface px-3 py-1.5 text-xs font-medium outline-none focus:border-rose"
            >
              <option value="">{t('all_categories_filter')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {heldSales.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {heldSales.map((h) => (
              <button
                key={h.id}
                onClick={() => handleRestoreHeldSale(h.id)}
                className="flex items-center gap-1.5 rounded-full border border-amber/30 bg-amber-soft px-3 py-1.5 text-xs font-medium text-amber hover:bg-amber-soft/70"
              >
                {h.customer?.fullName ?? t('pos_cart')} · {h.cart.length}
              </button>
            ))}
          </div>
        )}

        {/* ✅ YANGI: mobilda mahsulotlar to'ri umuman ko'rsatilmaydi —
            buning o'rniga: (a) qidiruv bo'sh va savat bo'sh bo'lsa —
            Billz uslubidagi shtrix-kod illyustratsiyasi, (b) qidiruv
            maydoniga yozilganda — tez, "zamonaviy" tez-taklif
            (autocomplete) ro'yxati, to'g'ridan-to'g'ri qidiruv
            ostida. Desktopda hech narsa o'zgarmaydi (pastdagi
            `hidden md:block` blok bilan). */}
        {search.trim() ? (
          <div className="rounded-2xl border border-ink/10 bg-surface shadow-sm md:hidden animate-fade-in">
            {filteredProducts.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-warm-gray">{t('pos_no_products_found')}</p>
            ) : (
              <ul className="max-h-[60vh] divide-y divide-ink/5 overflow-y-auto">
                {filteredProducts.slice(0, 8).map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => {
                        addToCart(p);
                        setSearch('');
                      }}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors active:bg-rose-soft/30"
                    >
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-ink/5">
                        {p.coverImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.coverImageUrl} alt={p.name_i18n.uz} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-warm-gray">
                            <ImageOff size={14} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{p.name_i18n.uz}</p>
                        <p className="truncate font-data text-xs text-warm-gray">{p.sku}</p>
                      </div>
                      <p className="shrink-0 font-data text-sm font-semibold text-rose">
                        {formatNumber(
                          isWholesaleMode && Number(p.wholesale_price) > 0
                            ? Number(p.wholesale_price)
                            : Number(p.sale_price)
                        )}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          cart.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-ink/15 bg-surface px-6 py-16 text-center md:hidden">
              <Barcode size={64} strokeWidth={1} className="text-ink/15" />
              <div>
                <p className="text-base font-semibold text-ink">{t('pos_cart_empty_title')}</p>
                <p className="mx-auto mt-1.5 max-w-[220px] text-sm text-warm-gray">{t('pos_cart_empty_hint')}</p>
              </div>
            </div>
          )
        )}

        <div className="hidden space-y-4 md:block">
        {frequentProducts.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-warm-gray">
              {t('frequently_sold_title')}
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {frequentProducts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="flex w-24 shrink-0 flex-col items-center gap-1.5 rounded-xl border border-ink/10 bg-surface p-2 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose hover:shadow-md active:scale-[0.98]"
                >
                  <div className="h-16 w-16 overflow-hidden rounded-lg bg-ink/5">
                    {p.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.coverImageUrl} alt={p.name_i18n.uz} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-warm-gray">
                        <ImageOff size={14} />
                      </div>
                    )}
                  </div>
                  <p className="line-clamp-2 text-[11px] leading-tight text-ink">{p.name_i18n.uz}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <EmptyState title={t('pos_no_products_found')} description={t('pos_no_products_desc')} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                onClick={() => addToCart(p)}
                className="group overflow-hidden rounded-2xl border border-ink/10 bg-surface text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose hover:shadow-lg active:scale-[0.98]"
              >
                <div className="aspect-square w-full bg-ink/5">
                  {p.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.coverImageUrl}
                      alt={p.name_i18n.uz}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-warm-gray">
                      <ImageOff size={20} />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <p className="line-clamp-2 text-sm font-medium text-ink">{p.name_i18n.uz}</p>
                  <p className="mt-1 font-data text-xs text-warm-gray">{p.sku}</p>
                  <p
                    className={`mt-2 font-data text-sm font-medium ${
                      isWholesaleMode && Number(p.wholesale_price) > 0 ? 'text-sage' : 'text-rose'
                    }`}
                  >
                    {formatNumber(
                      isWholesaleMode && Number(p.wholesale_price) > 0
                        ? Number(p.wholesale_price)
                        : Number(p.sale_price)
                    )}{' '}
                    {t('som')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
        </div>
      </div>

      <div>
        <Card className="sticky top-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart size={17} className="text-rose" />
              {t('pos_cart')}
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge tone="positive">{t('pos_shift_open_badge')}</Badge>
              {canManageShift && <button
                onClick={() => setIsCloseShiftOpen((v) => !v)}
                title={t('close_shift_button')}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-warm-gray hover:bg-ink/5 hover:text-danger"
              >
                <LogOut size={15} />
              </button>}
            </div>
          </CardHeader>

          {isCloseShiftOpen && (
            <div className="border-b border-ink/10 bg-porcelain px-5 py-4">
              <p className="mb-1 text-sm font-semibold">{t('close_shift_title')}</p>
              <p className="mb-3 text-xs text-warm-gray">{t('close_shift_desc')}</p>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={closingCash}
                  onChange={(e) => setClosingCash(e.target.value)}
                  placeholder={t('actual_cash_placeholder')}
                  className="w-full min-w-0 flex-1 rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                />
                <Button size="sm" variant="danger" onClick={handleCloseShift} disabled={isClosingShift}>
                  {isClosingShift ? t('closing_shift') : t('close_shift_button')}
                </Button>
              </div>
              {closeShiftError && <p className="mt-2 text-sm text-danger">{closeShiftError}</p>}
            </div>
          )}
          <CardContent className="space-y-3">
            {cart.length > 0 && canWholesale && (
              <button
                onClick={toggleWholesaleMode}
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] ${
                  isWholesaleMode
                    ? 'border-sage bg-sage text-white shadow-sm'
                    : 'border-ink/10 bg-surface text-ink hover:border-sage/40 hover:bg-sage-soft/30'
                }`}
              >
                <Percent size={14} />
                {t('wholesale_mode_toggle')}
              </button>
            )}
            {cart.length === 0 && (
              <p className="hidden py-4 text-center text-sm text-warm-gray md:block">{t('pos_cart_empty')}</p>
            )}

            {cart.map((line) => (
              <div key={line.productId} className="flex gap-3 rounded-xl border border-ink/5 p-2.5 text-sm shadow-[0_1px_2px_rgba(0,0,0,0.03)] animate-fade-in">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-ink/10 bg-ink/5">
                  {line.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={line.imageUrl} alt={line.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-warm-gray">
                      <ImageOff size={16} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium leading-snug text-ink">
                      {line.name}
                      {line.isWholesale && (
                        <span className="ml-1.5 rounded-full bg-sage-soft px-1.5 py-0.5 text-[10px] font-medium text-sage">
                          {t('wholesale_badge')}
                        </span>
                      )}
                    </p>
                    <button
                      onClick={() => updateQuantity(line.productId, 0)}
                      aria-label={t('pos_remove')}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-danger transition-colors hover:bg-danger-soft active:scale-90"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-ink/10 p-0.5">
                      <button
                        onClick={() => updateQuantity(line.productId, line.quantity - 1)}
                        aria-label={t('pos_decrease')}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-ink transition-colors hover:bg-rose-soft hover:text-rose active:scale-90"
                      >
                        <Minus size={13} />
                      </button>
                      <span className="w-6 text-center font-data font-medium">{line.quantity}</span>
                      <button
                        onClick={() => updateQuantity(line.productId, line.quantity + 1)}
                        aria-label={t('pos_increase')}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-ink transition-colors hover:bg-rose-soft hover:text-rose active:scale-90"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={line.price}
                        onChange={(e) => updatePrice(line.productId, e.target.value)}
                        className={`w-20 appearance-none rounded-lg border bg-surface px-2 py-1 text-right font-data text-sm outline-none transition-colors focus:border-rose [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                          line.price !== line.originalPrice ? 'border-amber text-amber' : 'border-ink/10 text-ink'
                        }`}
                        style={{ MozAppearance: 'textfield' }}
                      />
                      <span className="text-xs text-warm-gray">{t('som')}</span>
                    </div>
                  </div>

                  {noteEditingId === line.productId ? (
                    <input
                      type="text"
                      autoFocus
                      value={line.note ?? ''}
                      onChange={(e) => updateNote(line.productId, e.target.value)}
                      onBlur={() => setNoteEditingId(null)}
                      placeholder={t('note_placeholder')}
                      className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                    />
                  ) : line.note ? (
                    <button
                      onClick={() => setNoteEditingId(line.productId)}
                      className="w-full truncate rounded-lg bg-amber-soft/50 px-2 py-1 text-left text-xs text-amber transition-colors hover:bg-amber-soft"
                    >
                      {line.note}
                    </button>
                  ) : (
                    <button
                      onClick={() => setNoteEditingId(line.productId)}
                      className="text-xs text-warm-gray transition-colors hover:text-rose"
                    >
                      + {t('add_note_label')}
                    </button>
                  )}
                </div>
              </div>
            ))}

            {cart.length > 0 && (
              <div className="sticky bottom-0 -mx-5 -mb-4 space-y-3 border-t border-ink/10 bg-surface px-5 py-3 sm:static sm:mx-0 sm:mb-0 sm:border-t-0 sm:bg-transparent sm:p-0">
                <CustomerPicker
                  selected={customer}
                  onSelect={(c) => {
                    setCustomer(c);
                    setBonusToUse('');
                    setAllowDebt(false);
                    setPaidAmount('');
                  }}
                  onClear={() => {
                    setCustomer(null);
                    setBonusToUse('');
                    setAllowDebt(false);
                    setPaidAmount('');
                  }}
                />

                {customer && customer.bonusBalance > 0 && (
                  <div className="flex items-center gap-2 rounded-xl border border-sage/30 bg-sage-soft/30 p-3">
                    <Gift size={15} className="shrink-0 text-sage" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-warm-gray">
                        {t('bonus_balance_label')}: {formatNumber(customer.bonusBalance)}
                      </p>
                      <input
                        type="number"
                        min={0}
                        max={maxBonusUsable}
                        value={bonusToUse}
                        onChange={(e) => setBonusToUse(e.target.value)}
                        placeholder={t('use_bonus_placeholder')}
                        className="mt-1 w-full appearance-none rounded-lg border border-ink/10 bg-surface px-2.5 py-1.5 text-sm font-data outline-none focus:border-sage [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        style={{ MozAppearance: 'textfield' }}
                      />
                    </div>
                    {bonusToUse && (
                      <button
                        onClick={() => setBonusToUse('')}
                        aria-label={t('pos_remove')}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-danger transition-colors hover:bg-danger-soft active:scale-90"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}

                <div className="space-y-2 rounded-xl border border-ink/10 p-3">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-warm-gray">
                      <Percent size={12} />
                      {t('discount_label')}
                    </p>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={discountValue}
                      onChange={(e) => setDiscount(discountMode, e.target.value)}
                      placeholder={discountMode === 'amount' ? t('pos_pay_amount_ph') : t('enter_discount')}
                      className="min-w-0 flex-1 appearance-none rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      style={{ MozAppearance: 'textfield' }}
                    />
                    <div className="flex shrink-0 overflow-hidden rounded-xl border-2 border-ink/10">
                      <button
                        onClick={() => setDiscount('percent', '')}
                        className={`px-3 py-2 text-sm font-semibold transition-all ${
                          discountMode === 'percent' ? 'bg-rose text-white shadow-sm' : 'bg-surface text-ink hover:bg-rose-soft/40'
                        }`}
                      >
                        %
                      </button>
                      <button
                        onClick={() => setDiscount('amount', '')}
                        className={`px-3 py-2 text-sm font-semibold transition-all ${
                          discountMode === 'amount' ? 'bg-rose text-white shadow-sm' : 'bg-surface text-ink hover:bg-rose-soft/40'
                        }`}
                      >
                        {t('som')}
                      </button>
                    </div>
                  </div>

                  {discountMode === 'percent' && (
                    <div className="flex gap-1.5">
                      {[3, 5, 10, 15].map((preset) => (
                        <button
                          key={preset}
                          onClick={() => setDiscountValue(String(preset))}
                          className={`flex-1 rounded-lg border-2 px-2 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                            discountValue === String(preset)
                              ? 'border-rose bg-rose text-white shadow-sm'
                              : 'border-ink/10 bg-surface text-warm-gray hover:border-rose/30 hover:bg-rose-soft/30'
                          }`}
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {paymentMethods.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-medium uppercase tracking-wide text-warm-gray">
                        {t('payment_methods_title')}
                      </p>
                      <button
                        onClick={() => {
                          setSplitMode((v) => !v);
                          setSplits([]);
                        }}
                        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                          splitMode
                            ? 'bg-rose text-white shadow-sm'
                            : 'bg-rose-soft text-rose hover:bg-rose-soft/70'
                        }`}
                      >
                        <Layers size={12} />
                        {splitMode ? t('single_payment_mode') : t('mixed_payment_mode')}
                      </button>
                    </div>

                    {customer && (
                      <button
                        onClick={() => {
                          setAllowDebt((v) => {
                            if (v) setPaidAmount('');
                            return !v;
                          });
                        }}
                        className={`mb-2.5 flex w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] ${
                          allowDebt
                            ? 'border-amber bg-amber text-white shadow-sm'
                            : 'border-ink/10 bg-surface text-ink hover:border-amber/40 hover:bg-amber-soft/30'
                        }`}
                      >
                        <CreditCard size={15} />
                        {t('allow_debt_toggle')}
                      </button>
                    )}

                    {!splitMode ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap gap-2">
                          {paymentMethods.map((pm) => (
                            <button
                              key={pm.id}
                              onClick={() => setPaymentType(pm.code)}
                              className={`rounded-xl border-2 px-4 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] ${
                                paymentType === pm.code
                                  ? 'border-rose bg-rose text-white shadow-sm'
                                  : 'border-ink/10 bg-surface text-ink hover:border-rose/40 hover:bg-rose-soft/30'
                              }`}
                            >
                              {pm.display_name}
                            </button>
                          ))}
                        </div>

                        {allowDebt && (
                          <div className="space-y-1 rounded-xl border border-sage/30 bg-sage-soft/20 p-3">
                            <label className="text-xs text-warm-gray">{t('paid_now_label')}</label>
                            <input
                              type="number"
                              min={0}
                              max={total}
                              value={paidAmount}
                              onChange={(e) => setPaidAmount(e.target.value)}
                              placeholder={formatNumber(total)}
                              className="w-full appearance-none rounded-lg border border-ink/10 bg-surface px-2.5 py-1.5 text-sm font-data outline-none focus:border-sage [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                              style={{ MozAppearance: 'textfield' }}
                            />
                            {singleModeDebt > 0.01 && (
                              <p className="text-xs text-sage">
                                {t('remaining_becomes_debt')}: {formatNumber(singleModeDebt)}
                              </p>
                            )}
                          </div>
                        )}

                        {paymentType === 'naqd' && (
                          <div className="space-y-1.5 rounded-xl border border-ink/10 bg-porcelain p-3">
                            <div className="flex items-center gap-2">
                              <span className="shrink-0 text-xs text-warm-gray">{t('tendered_amount_label')}</span>
                              <input
                                type="number"
                                min={0}
                                value={tenderedAmount}
                                onChange={(e) => setTenderedAmount(e.target.value)}
                                className="min-w-0 flex-1 appearance-none rounded-lg border border-ink/10 bg-surface px-2.5 py-1.5 text-right text-sm font-data outline-none focus:border-rose [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                style={{ MozAppearance: 'textfield' }}
                              />
                            </div>
                            {changeDue !== null && (
                              <div className="flex items-center justify-between text-sm">
                                <span className="text-warm-gray">{t('change_due_label')}</span>
                                <span
                                  className={`font-data font-semibold ${changeDue >= 0 ? 'text-sage' : 'text-danger'}`}
                                >
                                  {formatNumber(Math.abs(changeDue))}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5 rounded-xl border border-rose/25 bg-gradient-to-b from-rose-soft/40 to-transparent p-3">
                        {splits.length > 0 && (
                          <div className="space-y-1.5">
                            {splits.map((s, i) => {
                              const pm = paymentMethods.find((m) => m.code === s.type);
                              return (
                                <div
                                  key={i}
                                  className="flex items-center justify-between rounded-lg border border-ink/10 bg-surface px-3 py-2 text-sm shadow-sm"
                                >
                                  <span className="font-medium">{pm?.display_name ?? s.type}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-data font-medium">{formatNumber(Number(s.amount))}</span>
                                    <button
                                      onClick={() => removeSplitLine(i)}
                                      aria-label={t('pos_remove')}
                                      className="flex h-6 w-6 items-center justify-center rounded-full text-danger transition-colors hover:bg-danger-soft active:scale-90"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <select
                            value={splitType}
                            onChange={(e) => setSplitType(e.target.value)}
                            disabled={remaining <= 0}
                            className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-2 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {paymentMethods.map((pm) => (
                              <option key={pm.code} value={pm.code}>
                                {pm.display_name}
                              </option>
                            ))}
                          </select>
                          <div className="flex gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={remaining > 0 ? remaining : 0}
                              value={splitAmount}
                              onChange={(e) => {
                                const v = e.target.value;
                                if (v === '' || (Number(v) <= remaining && Number(v) >= 0)) {
                                  setSplitAmount(v);
                                }
                              }}
                              disabled={remaining <= 0}
                              placeholder={t('split_amount_placeholder')}
                              className="min-w-0 flex-1 appearance-none rounded-xl border border-transparent bg-ink/[0.06] px-2.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40 disabled:cursor-not-allowed disabled:opacity-50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                              style={{ MozAppearance: 'textfield' }}
                            />
                            <Button
                              size="sm"
                              onClick={addSplitLine}
                              disabled={remaining <= 0 || !splitAmount}
                              className="shrink-0 active:scale-95"
                            >
                              {t('add_payment_line')}
                            </Button>
                          </div>
                        </div>

                        <div
                          className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                            remaining > 0.01 ? 'bg-surface' : 'bg-sage-soft/60'
                          }`}
                        >
                          <span className="text-warm-gray">{t('remaining_to_pay')}</span>
                          <span className={`font-data font-semibold ${remaining > 0.01 ? 'text-amber' : 'text-sage'}`}>
                            {remaining > 0.01 ? formatNumber(remaining) : t('fully_paid_label')}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1 pt-1">
                  {(discountAmount > 0 || bonusUsed > 0) && (
                    <>
                      <div className="flex items-center justify-between text-sm text-warm-gray">
                        <span>{t('subtotal_label')}</span>
                        <span className="font-data">{formatNumber(subtotal)} {t('som')}</span>
                      </div>
                      {discountAmount > 0 && (
                        <div className="flex items-center justify-between text-sm text-amber">
                          <span>{t('discount_label')}</span>
                          <span className="font-data">-{formatNumber(discountAmount)} {t('som')}</span>
                        </div>
                      )}
                      {bonusUsed > 0 && (
                        <div className="flex items-center justify-between text-sm text-sage">
                          <span>{t('bonus_used_label')}</span>
                          <span className="font-data">-{formatNumber(bonusUsed)} {t('som')}</span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex items-center justify-between font-medium">
                    <span>{t('pos_total')}</span>
                    <span className="font-data text-lg">{formatNumber(total)} {t('som')}</span>
                  </div>
                </div>

                {error && <p className="mt-1 text-sm text-danger">{error}</p>}

                <div className="mt-2 flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={handleHoldSale}
                    className="min-h-[46px] rounded-xl transition-all active:scale-95"
                    title={t('hold_sale')}
                  >
                    <PauseCircle size={16} />
                  </Button>
                  <Button
                    onClick={handleCheckout}
                    disabled={isPending || (splitMode && Math.abs(remaining) > 0.01 && !allowDebt)}
                    className="min-h-[46px] flex-1 rounded-xl text-base font-semibold shadow-sm transition-all active:scale-[0.98]"
                  >
                    {isPending ? t('pos_processing') : t('pos_pay_cash')}
                  </Button>
                </div>
                {splitMode && Math.abs(remaining) > 0.01 && !allowDebt && (
                  <p className="text-center text-xs text-amber">{t('payments_must_match_total')}</p>
                )}
                {splitMode && Math.abs(remaining) > 0.01 && allowDebt && (
                  <p className="text-center text-xs text-sage">
                    {t('remaining_becomes_debt')}: {formatNumber(remaining)}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

    </div>
      {receipt && (
        <PosReceipt
          company={company}
          orderNumber={receipt.orderNumber}
          createdAt={receipt.createdAt}
          cashierName={cashierName}
          customerName={receipt.customerName}
          items={receipt.items}
          subtotal={receipt.subtotal}
          discount={receipt.discount}
          total={receipt.total}
          payments={receipt.payments}
          onClose={() => setReceipt(null)}
        />
      )}



      <BarcodeScannerModal
        open={isCameraScannerOpen}
        onClose={() => {
          setIsCameraScannerOpen(false);
          setScanCard(null);
        }}
        onDetected={handleCameraScan}
        continuous
        topSlot={
          scanCard ? (
            <div key={scanCard.key} className="flex items-center gap-3 rounded-[28px] bg-surface p-3 shadow-[0_10px_30px_rgba(0,0,0,0.18)] animate-fade-in">
              <button
                type="button"
                onClick={() => {
                  if (addToCart(scanCard.product)) playScanBeep();
                  else playScanError();
                }}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-rose text-[20px] font-bold text-white active:scale-95"
                aria-label="+1"
              >
                +1
              </button>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[16px] font-bold leading-snug text-ink">{scanCard.product.name_i18n.uz}</p>
                <p className="font-data text-[15px] font-semibold text-rose">
                  {formatNumber(Number(cart.find((l) => l.productId === scanCard.product.id)?.price ?? scanCard.product.sale_price))}
                  {(cart.find((l) => l.productId === scanCard.product.id)?.quantity ?? 0) > 1 && (
                    <span className="ml-2 text-warm-gray">× {cart.find((l) => l.productId === scanCard.product.id)?.quantity}</span>
                  )}
                </p>
                <p className="truncate font-data text-[13px] text-warm-gray">
                  {[scanCard.product.sku, scanCard.product.barcode].filter(Boolean).join(' / ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const line = cart.find((l) => l.productId === scanCard.product.id);
                  if (line) updateQuantity(line.productId, line.quantity - 1);
                  setScanCard(null);
                }}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-red-500 text-white active:scale-95"
                aria-label={t('delete')}
              >
                <Trash2 size={24} />
              </button>
            </div>
          ) : null
        }
      />
    </>
  );
}
