'use client';

import { allBarcodes } from '@/lib/utils/barcodes';
import { usePerms } from '@/lib/auth/perms-context';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Trash2,
  MoreHorizontal,
  ImageOff,
  ChevronLeft,
  ChevronRight,
  User,
  Percent,
  Tag,
  Gift,
  Banknote,
  CreditCard,
  XCircle,
  PauseCircle,
  LogOut,
  Check,
  StickyNote,
  X,
  ArrowLeftRight,
  Clock3,
} from 'lucide-react';
import { AccountSheet } from '@/components/account/account-sheet';
import { BotOrdersBell } from '@/components/orders/bot-orders-bell';
import { CustomerPage, SellerPage, DiscountPage, NotePage, PromoSheet, PayAmountSheet } from '@/components/pos/mobile-pos-pages';
import { listPosSellersAction } from '@/lib/actions/pos';
import { Modal } from '@/components/ui/modal';
import { readExchange, writeExchange, EXCHANGE_EVT, type ExchangeSelection } from '@/lib/pos/exchange-store';
import { exchangeSaleAction } from '@/lib/actions/exchange';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';
import { useVisualViewport } from '@/lib/hooks/use-visual-viewport';
import { matchesTokens, searchTokens } from '@/lib/search';

// ---------------------------------------------------------------------
// Telefon uchun sotuv ekrani (Billz uslubi). Barcha holat va hisob-kitob
// PosClient'da qoladi — bu yerda faqat ko'rinish va telefon oqimi:
//   Savat  →  Tranzaksiya (Tafsilotlar / To'lov)  →  Chek
// To'lov usullari faqat Sozlamalar → To'lov usullari'da (bosh admin)
// qo'shiladi; kassada ular faqat tanlanadi.
// ---------------------------------------------------------------------

type Product = {
  id: string;
  sku: string;
  name_i18n: { uz: string };
  sale_price: number;
  wholesale_price?: number;
  barcode: string | null;
  extra_barcodes?: string[] | null;
  coverImageUrl?: string | null;
  parent_id?: string | null;
  variant_attributes?: Record<string, string> | null;
};

export type MobileCartLine = {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string | null;
  barcode?: string | null;
  sku?: string;
  /** Asl (chegirmasiz) narx — qo'lda chegirma foizi shundan hisoblanadi */
  basePrice?: number;
};

type PaymentMethod = { id: string; code: string; display_name: string };
type SelectedCustomer = { id: string; fullName: string; phone: string; bonusBalance: number };
export type MobilePayment = { payment_type: string; amount: number };
export type MobileSaleExtras = { sellerId?: string; comment?: string };

const UZS = 'UZS';

function Money({ value, className = '' }: { value: number; className?: string }) {
  return (
    <span className={className}>
      {formatNumber(value)} {UZS}
    </span>
  );
}

/** Chapga surib "O'chirish" tugmasini ochadigan savat qatori. */
function SwipeRow({ onDelete, deleteLabel, children }: { onDelete: () => void; deleteLabel: string; children: React.ReactNode }) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const horizontal = useRef<boolean | null>(null);
  const OPEN = -104;

  return (
    <div className={`relative overflow-hidden rounded-[22px] ${dx < 0 ? 'bg-danger' : 'bg-surface'}`}>
      <button
        type="button"
        onClick={onDelete}
        className="absolute inset-y-0 right-0 flex w-[104px] items-center justify-center text-[16px] font-semibold text-white"
      >
        {deleteLabel}
      </button>
      <div
        className="relative bg-surface transition-transform duration-200 ease-out"
        style={{ transform: `translateX(${dx}px)`, transitionDuration: start.current ? '0ms' : undefined }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = { x: t.clientX, y: t.clientY, base: dx };
          horizontal.current = null;
        }}
        onTouchMove={(e) => {
          if (!start.current) return;
          const t = e.touches[0];
          const mx = t.clientX - start.current.x;
          const my = t.clientY - start.current.y;
          if (horizontal.current === null && (Math.abs(mx) > 6 || Math.abs(my) > 6)) {
            horizontal.current = Math.abs(mx) > Math.abs(my);
          }
          if (!horizontal.current) return;
          setDx(Math.max(OPEN - 20, Math.min(0, start.current.base + mx)));
        }}
        onTouchEnd={() => {
          start.current = null;
          setDx((v) => (v < OPEN / 2 ? OPEN : 0));
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Billz'dagi kabi oq kartochka-qator: ikonka, sarlavha, o'ngda "Qo'shish >". */
function DetailRow({
  icon,
  title,
  value,
  actionLabel,
  onClick,
  onClear,
}: {
  icon: React.ReactNode;
  title: string;
  value?: string | null;
  actionLabel: string;
  onClick?: () => void;
  onClear?: () => void;
}) {
  return (
    <div className="flex min-h-[76px] items-center gap-3.5 rounded-[22px] bg-surface px-5 py-3.5">
      <span className="shrink-0 text-rose">{icon}</span>
      <button type="button" onClick={onClick} disabled={!onClick} className="min-w-0 flex-1 text-left">
        <p className="text-[18px] font-semibold text-ink">{title}</p>
        {value && <p className="truncate text-[16px] font-medium text-rose">{value}</p>}
      </button>
      {value && onClear ? (
        <button type="button" onClick={onClear} aria-label="×" className="shrink-0 text-danger">
          <XCircle size={24} fill="currentColor" className="text-danger [&>path]:stroke-white [&>line]:stroke-white" />
        </button>
      ) : onClick ? (
        <button type="button" onClick={onClick} className="flex shrink-0 items-center gap-1 text-[17px] font-medium text-rose">
          {value ? null : actionLabel}
          <ChevronRight size={22} />
        </button>
      ) : null}
    </div>
  );
}

export function MobilePos({
  cart,
  products,
  wholesale,
  search,
  onSearch,
  available,
  onAdd,
  onQty,
  onLinePrice,
  onClearCart,
  onOpenScanner,
  paymentMethods,
  cashierName,
  customer,
  onCustomer,
  discountMode,
  discountValue,
  onDiscount,
  discountAmount,
  bonusBalance,
  bonusUsed,
  bonusToUse,
  onBonus,
  promoCode,
  onPromo,
  subtotal,
  total,
  isPending,
  error,
  onSubmit,
  heldSales,
  onHold,
  onRestoreHeld,
  onToggleWholesale,
  onCloseShift,
  canManageShift = true,
}: {
  cart: MobileCartLine[];
  products: Product[];
  wholesale: boolean;
  search: string;
  onSearch: (v: string) => void;
  /** Ombordagi qoldiq (savatga qo'shish mumkin bo'lgan miqdor) — qidiruvda qolmaganlar yashiriladi */
  available?: (productId: string) => number;
  onAdd: (p: Product) => void;
  onQty: (productId: string, qty: number) => void;
  onLinePrice: (productId: string, price: number) => void;
  onClearCart: () => void;
  onOpenScanner: () => void;
  paymentMethods: PaymentMethod[];
  cashierName: string;
  customer: SelectedCustomer | null;
  onCustomer: (c: SelectedCustomer | null) => void;
  discountMode: 'percent' | 'amount';
  discountValue: string;
  onDiscount: (mode: 'percent' | 'amount', value: string) => void;
  discountAmount: number;
  bonusBalance: number;
  bonusUsed: number;
  bonusToUse: string;
  onBonus: (v: string) => void;
  promoCode: string;
  onPromo: (v: string) => void;
  subtotal: number;
  total: number;
  isPending: boolean;
  error: string | null;
  onSubmit: (payments: MobilePayment[], extras: MobileSaleExtras) => Promise<boolean>;
  heldSales: { id: string; count: number; label: string }[];
  onHold: () => void;
  onRestoreHeld: (id: string) => void;
  onToggleWholesale: () => void;
  onCloseShift: (cash: number) => Promise<void>;
  canManageShift?: boolean;
}) {
  const { t } = useTranslation();
  const { canWholesale } = usePerms();
  const [screen, setScreen] = useState<'cart' | 'checkout'>('cart');
  const [lineEdit, setLineEdit] = useState<MobileCartLine | null>(null);
  const [tab, setTab] = useState<'details' | 'payment'>('details');
  const [sheet, setSheet] = useState<null | 'more' | 'held' | 'bonus' | 'close'>(null);
  const [page, setPage] = useState<null | 'customer' | 'seller' | 'discount' | 'promo' | 'note'>(null);
  const [sellers, setSellers] = useState<{ id: string; fullName: string }[] | null>(null);
  const [seller, setSeller] = useState<{ id: string | null; fullName: string } | null>({ id: null, fullName: cashierName });
  const [note, setNote] = useState('');
  const [draft, setDraft] = useState('');
  const [draftMode, setDraftMode] = useState<'percent' | 'amount'>('percent');
  const [txNo, setTxNo] = useState('');

  // To'lov holati: har usulga kiritilgan summa (Billz uslubi).
  const [mixed, setMixed] = useState(false);
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [payFor, setPayFor] = useState<string | null>(null);
  const [debt, setDebt] = useState(false);

  const count = cart.reduce((s, l) => s + l.quantity, 0);

  // ---- Qaytarish / almashtirish (Billz uslubi): sotuvdan tanlangan mahsulotlar kassada
  const [exch, setExch] = useState<ExchangeSelection | null>(null);
  const [exchOpen, setExchOpen] = useState(false);
  const [exchBusy, setExchBusy] = useState(false);
  const [exchErr, setExchErr] = useState<string | null>(null);
  const [exchDone, setExchDone] = useState<string | null>(null);
  const [exchMethod, setExchMethod] = useState('naqd');
  const [exchReason, setExchReason] = useState<'Yoqmadi' | 'Brak' | 'Boshqa'>('Yoqmadi');
  const [exchResellable, setExchResellable] = useState(true);
  useEffect(() => {
    const sync = () => setExch(readExchange());
    sync();
    window.addEventListener(EXCHANGE_EVT, sync);
    return () => window.removeEventListener(EXCHANGE_EVT, sync);
  }, []);
  const exchCount = (exch?.items ?? []).reduce((a, x) => a + x.quantity, 0);
  const exchCredit = Math.round((exch?.items ?? []).reduce((a, x) => a + x.price * x.quantity, 0));
  const exchNet = Math.round(total - exchCredit);
  const coverOf = (productId: string, parentId?: string | null) =>
    products.find((p) => p.id === productId)?.coverImageUrl ??
    (parentId ? products.find((p) => p.parent_id === parentId)?.coverImageUrl : null) ??
    null;

  async function cancelExchange() {
    if (
      await confirmDialog("Qaytarish/almashtirish bekor qilinsinmi? Tanlangan mahsulotlar ro'yxatdan olinadi.", {
        title: 'Bekor qilish',
        confirmText: 'Ha, bekor qilish',
        cancelText: "Yo'q",
        destructive: true,
        sheet: true,
      })
    )
      writeExchange(null);
  }

  function setExchQty(orderItemId: string, q: number) {
    if (!exch) return;
    const items = exch.items
      .map((x) => (x.orderItemId === orderItemId ? { ...x, quantity: Math.max(0, Math.min(x.max, q)) } : x))
      .filter((x) => x.quantity > 0);
    writeExchange(items.length ? { ...exch, items } : null);
  }

  async function submitExchange() {
    if (!exch) return;
    setExchBusy(true);
    setExchErr(null);
    const kc = subtotal > 0 ? Math.max(0, (subtotal - discountAmount) / subtotal) : 1;
    const r = await exchangeSaleAction({
      orderId: exch.orderId,
      orderNumber: exch.orderNumber,
      returns: exch.items.map((x) => ({ orderItemId: x.orderItemId, quantity: x.quantity, value: x.price * x.quantity })),
      newItems: cart.map((l) => ({ product_id: l.productId, quantity: l.quantity, price: Math.round(l.price * kc * 100) / 100 })),
      diffPaymentType: exchMethod,
      reason: cart.length ? `Almashtirish: ${exchReason}` : exchReason,
      isResellable: exchResellable,
    }).catch((e: unknown) => ({ error: e instanceof Error ? e.message : 'Xatolik' }));
    setExchBusy(false);
    if ('error' in r) {
      setExchErr(r.error);
      return;
    }
    writeExchange(null);
    onClearCart();
    setExchOpen(false);
    setExchDone(
      r.newOrderNumber
        ? `Almashtirildi · yangi sotuv #${r.newOrderNumber}${r.diff > 0 ? ` · olindi ${formatNumber(r.diff)} UZS` : r.diff < 0 ? ` · qaytarildi ${formatNumber(-r.diff)} UZS` : ''}`
        : `Qaytarildi · ${formatNumber(-r.diff)} UZS`
    );
    setTimeout(() => setExchDone(null), 5000);
  }
  // Qidiruv bosilganda — sarlavha yashirinib, qidiruv tepaga chiqadi (Billz'dagidek)
  const [searchOpen, setSearchOpen] = useState(() => !!search.trim());
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (search.trim()) setSearchOpen(true);
  }, [search]);

  // Qidiruv: bitta mahsulotning variantlari bitta qatorga jamlanadi.
  type Hit = { kind: 'product'; p: Product } | { kind: 'group'; parentId: string; name: string; items: Product[]; cover?: string | null };
  const results = useMemo<Hit[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const tk = searchTokens(q);
    const has = (p: Product) => !available || available(p.id) > 0;
    const all = products.filter((p) => matchesTokens(tk, p.name_i18n.uz, p.sku, p.barcode, ...(p.extra_barcodes ?? [])));
    // Shtrix-kod/SKU aniq mos kelsa — to'g'ridan-to'g'ri variant (qolmagan bo'lsa ham — bosilsa «Omborda qolmagan!»).
    const exact = all.filter((p) => allBarcodes(p).some((b) => b.toLowerCase() === q) || p.sku.toLowerCase() === q);
    // Nom/brend bo'yicha qidiruvda omborda qolmaganlar chiqmaydi
    const matched = all.filter(has);
    const hits: Hit[] = [];
    const groups = new Map<string, Hit & { kind: 'group' }>();
    for (const p of exact.length ? exact : matched) {
      if (p.parent_id && !exact.length) {
        let g = groups.get(p.parent_id);
        if (!g) {
          const suffix = ' / ' + Object.values(p.variant_attributes ?? {}).join(' / ');
          const name = p.name_i18n.uz.endsWith(suffix) ? p.name_i18n.uz.slice(0, -suffix.length) : p.name_i18n.uz;
          const siblings = products.filter((x) => x.parent_id === p.parent_id && has(x));
          g = { kind: 'group', parentId: p.parent_id, name, items: siblings, cover: p.coverImageUrl };
          groups.set(p.parent_id, g);
          hits.push(g);
        }
      } else hits.push({ kind: 'product', p });
      if (hits.length >= 200) break;
    }
    return hits;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, search, available]);
  const [variantGroup, setVariantGroup] = useState<{ name: string; items: Product[] } | null>(null);

  const paid = Object.values(amounts).reduce((sum, v) => sum + v, 0);
  const due = Math.round((total - paid) * 100) / 100;
  // Ortiqcha to'lov faqat naqdda bo'lishi mumkin — u qaytim bo'ladi.
  const change = due < -0.01 && (amounts['naqd'] ?? 0) > 0 ? Math.min(-due, amounts['naqd']) : 0;
  const canPay =
    !isPending &&
    cart.length > 0 &&
    (Object.keys(amounts).length > 0 || (debt && !!customer)) &&
    (due <= 0.01 || (debt && !!customer)) &&
    !(due < -0.01 && change < -due - 0.01);

  function resetPayment() {
    setMixed(false);
    setAmounts({});
    setPayFor(null);
    setDebt(false);
  }

  function openCheckout() {
    if (cart.length === 0) return;
    setTxNo(String(Date.now()).slice(-12));
    setTab('details');
    resetPayment();
    setScreen('checkout');
  }

  /** Varaqdan summa qo'shish: oddiy rejimda bitta usul, aralashda bir nechta. */
  function addAmount(code: string, value: number) {
    if (!(value > 0)) return;
    setAmounts((prev) => (mixed ? { ...prev, [code]: value } : { [code]: value }));
    setPayFor(null);
  }

  async function pay() {
    const payments: MobilePayment[] = Object.entries(amounts)
      .map(([code, v]) => ({ payment_type: code, amount: code === 'naqd' ? Math.max(v - change, 0) : v }))
      .filter((p) => p.amount > 0);
    const ok = await onSubmit(payments, { sellerId: seller?.id ?? undefined, comment: note || undefined });
    if (ok) {
      resetPayment();
      setNote('');
      setSeller({ id: null, fullName: cashierName });
      setScreen('cart');
    }
  }

  async function clearCart() {
    if (
      await confirmDialog(t('pm_clear_cart_msg'), {
        title: t('pm_clear_cart_title'),
        confirmText: t('pm_clear_cart_yes'),
        cancelText: t('pm_clear_cart_no'),
        destructive: true,
        sheet: true,
      })
    )
      onClearCart();
  }

  // -------------------------------------------------------------- SAVAT
  const cartScreen = (
    <div className="-mx-4 -mt-4 flex min-h-[calc(100dvh-68px)] flex-col">
      <style>{'@media (max-width: 767px) { [data-topbar] { display: none; } }'}</style>

      <header
        className={`rounded-b-[24px] bg-surface px-5 pb-4 ${searchOpen ? 'sticky top-0 z-30 shadow-sm' : ''}`}
        style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}
      >
        {!searchOpen && (
          <>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="text-[30px] font-bold tracking-tight text-ink">{exch ? 'Qaytarish' : t('pm_cart')}</h1>
            {exch ? (
              <button
                type="button"
                onClick={cancelExchange}
                className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-full bg-ink/[0.06] px-3.5 text-[20px] font-semibold"
                aria-label="Qaytarishni bekor qilish"
              >
                <span className="text-rose">{exchCount}</span>
                <Trash2 size={20} className="text-danger" fill="currentColor" strokeWidth={1.5} stroke="white" />
              </button>
            ) : (
            <button
              type="button"
              onClick={count > 0 ? clearCart : undefined}
              className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-full bg-ink/[0.06] px-3.5 text-[20px] font-semibold"
              aria-label={count > 0 ? t('pm_clear_cart') : undefined}
            >
              <span className={count > 0 ? 'text-rose' : 'text-warm-gray'}>{count}</span>
              {count > 0 && <Trash2 size={20} className="text-danger" fill="currentColor" strokeWidth={1.5} stroke="white" />}
            </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <BotOrdersBell />
            <button
              type="button"
              onClick={() => setSheet('more')}
              className="relative flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.06] text-rose"
              aria-label="..."
            >
              <MoreHorizontal size={24} strokeWidth={2.6} />
              {heldSales.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
                  {heldSales.length}
                </span>
              )}
            </button>
            <AccountSheet fullName={cashierName} storeName={null} />
          </div>
        </div>

          </>
        )}
        <div className={`flex items-center gap-2 ${searchOpen ? '' : 'mt-3.5'}`}>
          <div className="relative min-w-0 flex-1">
            <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              onFocus={() => {
                setSearchOpen(true);
                window.scrollTo({ top: 0 });
              }}
              placeholder={t('pm_search')}
              className={`h-[52px] w-full rounded-2xl pl-12 pr-4 text-[17px] text-ink outline-none placeholder:text-warm-gray/80 ${
                searchOpen ? 'bg-ink/[0.06] ring-2 ring-rose/40' : 'bg-ink/[0.06] focus:bg-ink/[0.08]'
              }`}
            />
          </div>
          {searchOpen && (
            <button
              type="button"
              onClick={() => {
                onSearch('');
                setSearchOpen(false);
                searchRef.current?.blur();
              }}
              className="h-[52px] shrink-0 px-2 text-[16px] font-semibold text-rose"
            >
              Bekor
            </button>
          )}
        </div>
        {wholesale && (
          <button
            type="button"
            onClick={onToggleWholesale}
            className="mt-3 flex h-10 w-full items-center justify-center rounded-full bg-violet-500 text-[15px] font-medium text-white"
          >
            {t('pm_wholesale_on')}
          </button>
        )}
      </header>

      <div className="flex-1 space-y-3 px-3 pb-40 pt-3">
        {search.trim() ? (
          <div className="overflow-hidden rounded-[22px] bg-surface">
            {results.length === 0 ? (
              <p className="px-5 py-8 text-center text-[15px] text-warm-gray">{t('pm_not_found')}</p>
            ) : (
              <ul className="divide-y divide-ink/[0.06]">
                {results.map((h) => {
                  if (h.kind === 'group') {
                    return (
                      <li key={h.parentId}>
                        <button
                          type="button"
                          onClick={() => setVariantGroup({ name: h.name, items: h.items })}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-ink/[0.04]"
                        >
                          <Thumb url={h.cover} alt={h.name} size={48} />
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{h.name}</p>
                            <p className="text-[13px] font-medium text-rose">{h.items.length} {t('pos_variants_pick')}</p>
                          </div>
                          <ChevronRight size={20} className="shrink-0 text-ink/30" />
                        </button>
                      </li>
                    );
                  }
                  const p = h.p;
                  const price = wholesale && Number(p.wholesale_price) > 0 ? Number(p.wholesale_price) : Number(p.sale_price);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onAdd(p);
                          onSearch('');
                          setSearchOpen(false);
                          searchRef.current?.blur();
                        }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-ink/[0.04]"
                      >
                        <Thumb url={p.coverImageUrl} alt={p.name_i18n.uz} size={48} />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{p.name_i18n.uz}</p>
                          <p className="truncate text-[13px] text-warm-gray">{p.barcode || p.sku}</p>
                        </div>
                        <Money value={price} className="shrink-0 text-[15px] font-semibold text-rose" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : searchOpen ? (
          <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-[24px] bg-surface px-8 text-center">
            <Search size={56} className="text-ink/15" />
            <p className="mt-5 text-[20px] font-bold text-ink">Mahsulot qidiring</p>
            <p className="mt-1.5 text-[15px] leading-snug text-warm-gray">Nomi, SKU yoki shtrix-kodini yozing</p>
          </div>
        ) : cart.length === 0 ? (
          <div className="flex min-h-[52vh] flex-col items-center justify-center rounded-[24px] bg-surface px-8 text-center">
            <BarcodeArt />
            <p className="mt-8 text-[22px] font-bold text-ink">{t('pos_cart_empty_title')}</p>
            <p className="mt-2 text-[16px] leading-snug text-warm-gray">
              {exch ? "Almashtirish uchun mahsulot qo'shish uchun skanerdan foydalaning yoki qidiring" : t('pos_cart_empty_hint')}
            </p>
          </div>
        ) : (
          cart.map((l) => (
            <SwipeRow key={l.productId} onDelete={() => onQty(l.productId, 0)} deleteLabel={t('pm_delete')}>
              <div className="flex items-center gap-3 px-4 py-4">
                <Thumb url={l.imageUrl} alt={l.name} size={72} />
                <button type="button" onClick={() => setLineEdit(l)} className="min-w-0 flex-1 text-left">
                  <p className="line-clamp-2 text-[17px] font-semibold leading-snug text-ink">{l.name}</p>
                  {(() => {
                    // Chekdagi umumiy chegirma ham har bir mahsulotga taqsimlab ko'rsatiladi (Billz'dagidek)
                    const kc = subtotal > 0 ? Math.max(0, (subtotal - discountAmount) / subtotal) : 1;
                    const eff = Math.round(l.price * kc * 100) / 100;
                    const base = l.basePrice != null && l.basePrice > 0 ? l.basePrice : l.price;
                    const pct = base > 0 ? (1 - eff / base) * 100 : 0;
                    const disc = base - eff > 0.009;
                    return (
                      <>
                        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                          <Money value={eff} className={`text-[16px] font-medium ${disc ? 'text-danger' : 'text-rose'}`} />
                          {disc && <Money value={base} className="text-[13px] text-warm-gray line-through" />}
                        </span>
                        {disc && (
                          <span className="flex items-center gap-1 text-[13px] font-medium text-danger">
                            <Tag size={13} />
                            {t('pos_line_discount_pct').replace('{p}', String(Math.round(pct * 100) / 100))}
                          </span>
                        )}
                      </>
                    );
                  })()}
                  <p className="truncate text-[14px] text-warm-gray">
                    {[l.barcode, l.sku].filter(Boolean).join(' / ')}
                  </p>
                </button>
                <div className="flex h-14 shrink-0 items-center rounded-2xl bg-ink/[0.06]">
                  <button
                    type="button"
                    onClick={() => onQty(l.productId, l.quantity - 1)}
                    className="flex h-14 w-11 items-center justify-center text-[26px] font-medium text-rose"
                    aria-label="-"
                  >
                    −
                  </button>
                  <span className="min-w-[22px] text-center text-[18px] font-medium text-ink">{l.quantity}</span>
                  <button
                    type="button"
                    onClick={() => onQty(l.productId, l.quantity + 1)}
                    className="flex h-14 w-11 items-center justify-center text-[26px] font-medium text-rose"
                    aria-label="+"
                  >
                    +
                  </button>
                </div>
              </div>
            </SwipeRow>
          ))
        )}
        {exch && !searchOpen && (
          <section className="overflow-hidden rounded-[24px] bg-surface">
            <p className="border-b border-ink/[0.06] px-5 py-4 text-[20px] font-bold text-ink">
              Qaytish / almashtirish uchun <span className="font-data text-[15px] font-medium text-warm-gray">#{exch.orderNumber}</span>
            </p>
            <ul className="divide-y divide-ink/[0.06]">
              {exch.items.map((x) => (
                <li key={x.orderItemId}>
                  <SwipeRow onDelete={() => setExchQty(x.orderItemId, 0)} deleteLabel={t('pm_delete')}>
                    <div className="flex items-center gap-3 px-4 py-4">
                      <Thumb url={coverOf(x.productId, x.parentId)} alt={x.name} size={64} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[16px] font-semibold leading-snug text-ink">{x.name}</p>
                        <Money value={x.price} className="text-[15px] font-medium text-rose" />
                        <p className="truncate text-[13px] text-warm-gray">{[x.sku, x.barcode].filter(Boolean).join(' / ')}</p>
                      </div>
                      {x.max > 1 ? (
                        <div className="flex h-12 shrink-0 items-center rounded-2xl bg-ink/[0.06]">
                          <button type="button" onClick={() => setExchQty(x.orderItemId, x.quantity - 1)} className="flex h-12 w-10 items-center justify-center text-[24px] text-rose" aria-label="-">
                            −
                          </button>
                          <span className="min-w-[20px] text-center text-[17px] font-medium">{x.quantity}</span>
                          <button
                            type="button"
                            onClick={() => setExchQty(x.orderItemId, x.quantity + 1)}
                            disabled={x.quantity >= x.max}
                            className="flex h-12 w-10 items-center justify-center text-[24px] text-rose disabled:opacity-30"
                            aria-label="+"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span className="flex h-12 min-w-[60px] shrink-0 items-center justify-center rounded-2xl border-2 border-dashed border-ink/15 px-2 text-[15px] text-ink/70">
                          {x.quantity} ta
                        </span>
                      )}
                    </div>
                  </SwipeRow>
                </li>
              ))}
            </ul>
          </section>
        )}
        {exchDone && <p className="rounded-2xl bg-sage/10 px-4 py-3 text-center text-[15px] font-medium text-sage">{exchDone}</p>}
      </div>

      {/* Pastki amallar: Skaner + jami summa */}
      <div
        className="fixed inset-x-0 z-30 rounded-t-[28px] bg-surface px-4 pb-3 pt-4 shadow-[0_-6px_24px_rgba(0,0,0,0.05)]"
        style={{ bottom: 'calc(68px + max(env(safe-area-inset-bottom), 30px))' }}
      >
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onOpenScanner}
            className="flex h-[60px] flex-1 items-center justify-center gap-2.5 rounded-full bg-ink/[0.06] text-[18px] font-semibold text-ink/75 active:scale-[0.98]"
          >
            <ScannerIcon />
            {t('pm_scanner')}
          </button>
          {exch ? (
            <button
              type="button"
              onClick={() => {
                setExchErr(null);
                setExchOpen(true);
              }}
              className="flex h-[60px] flex-1 items-center justify-center rounded-full bg-rose text-[18px] font-semibold text-white active:scale-[0.98]"
            >
              <Money value={exchNet} />
            </button>
          ) : (
            cart.length > 0 && (
              <button
                type="button"
                onClick={openCheckout}
                className="flex h-[60px] flex-1 items-center justify-center rounded-full bg-rose text-[18px] font-semibold text-white active:scale-[0.98]"
              >
                <Money value={total} />
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );

  // ------------------------------------------------------- TRANZAKSIYA
  const checkoutScreen = (
    <div className="fixed inset-0 z-50 flex flex-col bg-porcelain animate-fade-in">
      <div className="rounded-b-[24px] bg-surface px-4 pb-4" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.75rem)' }}>
        <div className="relative flex h-12 items-center justify-center">
          <button
            type="button"
            onClick={() => setScreen('cart')}
            className="absolute left-0 flex h-11 w-11 items-center justify-center text-rose"
            aria-label="back"
          >
            <ChevronLeft size={30} />
          </button>
          <h2 className="text-[19px] font-bold text-ink">
            {t('pm_transaction')} #{txNo}
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-2 rounded-full bg-ink/[0.06] p-1">
          {(['details', 'payment'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`h-11 rounded-full text-[16px] font-medium transition ${
                tab === k ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.08)]' : 'text-warm-gray'
              }`}
            >
              {t(k === 'details' ? 'pm_details' : 'pm_payment')}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {tab === 'details' ? (
          <>
            <DetailRow
              icon={<User size={24} fill="currentColor" />}
              title={t('pm_customer')}
              value={customer?.fullName}
              actionLabel={t('pm_add')}
              onClick={() => setPage('customer')}
              onClear={() => onCustomer(null)}
            />
            <DetailRow
              icon={<CashRegisterIcon />}
              title={t('pm_seller')}
              value={seller?.fullName}
              actionLabel={t('pm_add')}
              onClick={() => {
                setPage('seller');
                if (sellers === null) listPosSellersAction().then(setSellers).catch(() => setSellers([]));
              }}
              onClear={() => setSeller(null)}
            />
            <DetailRow
              icon={<Percent size={24} strokeWidth={2.6} />}
              title={t('pm_discount')}
              value={
                discountAmount > 0
                  ? discountMode === 'percent'
                    ? `${discountValue}% · −${formatNumber(discountAmount)} ${UZS}`
                    : `−${formatNumber(discountAmount)} ${UZS}`
                  : null
              }
              actionLabel={t('pm_add')}
              onClick={() => setPage('discount')}
              onClear={() => onDiscount(discountMode, '')}
            />
            <DetailRow
              icon={<Tag size={24} fill="currentColor" stroke="white" />}
              title={t('pm_promo')}
              value={promoCode || null}
              actionLabel={t('pm_add')}
              onClick={() => setPage('promo')}
              onClear={() => onPromo('')}
            />
            <DetailRow
              icon={<StickyNote size={24} fill="currentColor" stroke="white" />}
              title={t('pm_note')}
              value={note || null}
              actionLabel={t('pm_add')}
              onClick={() => setPage('note')}
              onClear={() => setNote('')}
            />
            {customer && bonusBalance > 0 && (
              <DetailRow
                icon={<Gift size={24} />}
                title={`${t('pm_bonus')} (${formatNumber(bonusBalance)})`}
                value={bonusUsed > 0 ? `−${formatNumber(bonusUsed)} ${UZS}` : null}
                actionLabel={t('pm_add')}
                onClick={() => {
                  setDraft(bonusToUse);
                  setSheet('bonus');
                }}
                onClear={() => onBonus('')}
              />
            )}

            <div className="space-y-1.5 rounded-[22px] bg-surface px-5 py-4 text-[16px]">
              <div className="flex justify-between text-warm-gray">
                <span>{t('pm_items_count').replace('{n}', String(count))}</span>
                <Money value={subtotal} />
              </div>
              {subtotal - total > 0.01 && (
                <div className="flex justify-between text-amber">
                  <span>{t('pm_discount')}</span>
                  <span>−{formatNumber(subtotal - total)} {UZS}</span>
                </div>
              )}
              <div className="flex justify-between text-[19px] font-bold text-ink">
                <span>{t('pm_due')}</span>
                <Money value={total} />
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4 rounded-[24px] bg-surface px-4 py-6">
            <p className="text-center text-[40px] font-bold leading-none tracking-tight text-ink">
              {formatNumber(total)} <span className="text-[20px]">{UZS}</span>
            </p>

            <label className="flex h-14 items-center justify-between rounded-2xl bg-ink/[0.05] px-4">
              <span className="text-[17px] font-medium text-ink/75">{t('pm_mixed')}</span>
              <Toggle
                checked={mixed}
                onChange={(v) => {
                  setMixed(v);
                  setAmounts({});
                }}
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {paymentMethods.map((pm) => {
                const amt = amounts[pm.code];
                const active = amt !== undefined;
                return (
                  <div key={pm.id} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        // Oddiy rejim: usul tanlanadi va butun summa shu usulga yoziladi.
                        // Aralash to'lovda — summani kiritish varag'i ochiladi.
                        if (mixed) setPayFor(pm.code);
                        else setAmounts({ [pm.code]: total });
                      }}
                      className={`flex min-h-[108px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 transition active:scale-[0.98] ${
                        active ? 'bg-rose/[0.12]' : 'bg-ink/[0.05]'
                      }`}
                    >
                      {pm.code === 'naqd' ? (
                        <Banknote size={26} className="text-rose" fill="currentColor" stroke="white" />
                      ) : (
                        <CreditCard size={26} className="text-rose" fill="currentColor" stroke="white" />
                      )}
                      <span className="text-center text-[17px] font-semibold leading-tight text-ink">{pm.display_name}</span>
                      {active && (
                        <span className="text-[15px] font-medium text-rose">
                          {formatNumber(amt)} {UZS}
                        </span>
                      )}
                    </button>
                    {active && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...amounts };
                          delete next[pm.code];
                          setAmounts(next);
                        }}
                        aria-label={t('pm_remove')}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white shadow"
                      >
                        <X size={16} strokeWidth={3} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {change > 0 && (
              <div className="flex items-center justify-between rounded-2xl bg-sage/[0.1] px-4 py-3.5 text-[17px] font-semibold">
                <span className="text-ink/70">{t('pm_change')}</span>
                <span className="text-sage">
                  {formatNumber(change)} {UZS}
                </span>
              </div>
            )}

            {customer && (
              <label className="flex items-center justify-between gap-3 rounded-2xl bg-ink/[0.05] p-4">
                <span>
                  <span className="block text-[16px] font-medium text-ink">{t('pm_debt')}</span>
                  <span className="block text-[13px] text-warm-gray">{t('pm_debt_hint')}</span>
                </span>
                <Toggle checked={debt} onChange={setDebt} />
              </label>
            )}
          </div>
        )}
      </div>

      <div className="rounded-t-[28px] bg-surface px-4 pt-3" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}>
        {tab === 'payment' && (
          <p className={`mb-2.5 text-center text-[16px] font-medium ${due > 0.01 ? 'text-danger' : 'text-sage'}`}>
            {due > 0.01
              ? `${debt && customer ? t('pm_debt_amount') : t('pm_due')}: ${formatNumber(due)} ${UZS}`
              : t('pm_paid_full')}
          </p>
        )}
        {error && tab === 'payment' && <p className="mb-2 text-center text-[14px] text-danger">{error}</p>}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => {
              onHold();
              setScreen('cart');
            }}
            disabled={isPending}
            className="h-[60px] flex-1 rounded-full bg-ink/[0.06] text-[18px] font-semibold text-ink/75 active:scale-[0.98]"
          >
            {t('pm_hold')}
          </button>
          {tab === 'details' ? (
            <button
              type="button"
              onClick={() => setTab('payment')}
              className="h-[60px] flex-1 rounded-full bg-rose text-[18px] font-semibold text-white active:scale-[0.98]"
            >
              {t('pm_to_payment')}
            </button>
          ) : (
            <button
              type="button"
              onClick={pay}
              disabled={!canPay}
              className="h-[60px] flex-1 rounded-full bg-rose text-[18px] font-semibold text-white transition active:scale-[0.98] disabled:bg-ink/[0.06] disabled:text-warm-gray/70"
            >
              {isPending ? '…' : t('pm_pay')}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  // ------------------------------------------------------------ OYNALAR
  const sheets = (
    <>
      <Modal isOpen={exchOpen} onClose={() => !exchBusy && setExchOpen(false)} title={cart.length ? 'Almashtirish' : 'Qaytarish'} size="sm">
        <div className="space-y-4">
          <div className="space-y-1.5 rounded-2xl bg-ink/[0.04] p-4 text-[16px]">
            <div className="flex justify-between">
              <span className="text-warm-gray">Qaytayotgan ({exchCount} ta)</span>
              <Money value={exchCredit} className="font-data text-ink" />
            </div>
            {cart.length > 0 && (
              <div className="flex justify-between">
                <span className="text-warm-gray">Yangi mahsulot ({count} ta)</span>
                <Money value={total} className="font-data text-ink" />
              </div>
            )}
            <div className="flex justify-between border-t border-ink/[0.08] pt-2 text-[17px] font-semibold">
              <span className={exchNet > 0 ? 'text-rose' : exchNet < 0 ? 'text-amber' : 'text-sage'}>
                {exchNet > 0 ? "Mijoz to'laydi" : exchNet < 0 ? 'Mijozga qaytariladi' : "Farq yo'q"}
              </span>
              <Money value={Math.abs(exchNet)} className="font-data" />
            </div>
          </div>
          {exchNet !== 0 && (
            <div>
              <p className="mb-2 text-[14px] font-medium text-ink">{exchNet > 0 ? "To'lov turi" : 'Qaytarish usuli'}</p>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set(['naqd', ...paymentMethods.map((m) => m.code)])).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setExchMethod(code)}
                    className={`h-11 rounded-full px-4 text-[15px] font-medium ${exchMethod === code ? 'bg-rose text-white' : 'bg-ink/[0.06] text-ink/80'}`}
                  >
                    {paymentMethods.find((m) => m.code === code)?.display_name ?? (code === 'naqd' ? 'Naqd' : code)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="mb-2 text-[14px] font-medium text-ink">Sabab</p>
            <div className="flex flex-wrap gap-2">
              {(['Yoqmadi', 'Brak', 'Boshqa'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setExchReason(k);
                    setExchResellable(k !== 'Brak');
                  }}
                  className={`h-11 rounded-full px-4 text-[15px] font-medium ${exchReason === k ? 'bg-rose text-white' : 'bg-ink/[0.06] text-ink/80'}`}
                >
                  {k === 'Yoqmadi' ? "Yoqmadi / o'lchami to'g'ri kelmadi" : k}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-ink/[0.04] px-4 py-3">
            <span className="text-[15px] text-ink">Qaytgan mahsulot qayta sotiladi</span>
            <input type="checkbox" className="h-5 w-5 accent-rose" checked={exchResellable} onChange={(e) => setExchResellable(e.target.checked)} />
          </label>
          {exchErr && <p className="rounded-xl bg-red-50 px-3 py-2 text-[14px] text-red-700">{exchErr}</p>}
          <button
            type="button"
            onClick={submitExchange}
            disabled={exchBusy}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-60"
          >
            {exchBusy ? '...' : cart.length ? 'Almashtirishni tasdiqlash' : 'Qaytarishni tasdiqlash'}
          </button>
        </div>
      </Modal>
      {sheet === 'more' && (
        <ActionSheet title={t('pm_more_actions')} onClose={() => setSheet(null)} backLabel={t('pm_return')}>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/pos/exchange"
            className="flex h-[60px] w-full items-center gap-3.5 rounded-2xl bg-ink/[0.05] px-5 text-[17px] font-medium text-ink/80"
          >
            <ArrowLeftRight size={22} className="text-rose" />
            {t('pm_returns_exchanges')}
          </a>
          <button
            type="button"
            onClick={() => setSheet('held')}
            className="flex h-[60px] w-full items-center gap-3.5 rounded-2xl bg-ink/[0.05] px-5 text-[17px] font-medium text-ink/80"
          >
            <Clock3 size={22} className="text-rose" fill="currentColor" stroke="white" />
            <span className="flex-1 text-left">{t('pm_drafts')}</span>
            {heldSales.length > 0 && (
              <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-rose px-2 text-[13px] font-semibold text-white">
                {heldSales.length}
              </span>
            )}
          </button>
{canWholesale && (<div className="flex h-[60px] w-full items-center gap-3.5 rounded-2xl bg-ink/[0.05] px-5 text-[17px] font-medium text-ink/80">
            <Banknote size={22} className="text-rose" fill="currentColor" stroke="white" />
            <span className="flex-1">{t('pm_wholesale_prices')}</span>
            <Toggle checked={wholesale} onChange={() => onToggleWholesale()} />
          </div>)}
          {canManageShift && <button
            type="button"
            onClick={() => {
              setDraft('');
              setSheet('close');
            }}
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-medium text-danger"
          >
            <LogOut size={18} />
            {t('pm_close_shift')}
          </button>}
        </ActionSheet>
      )}

      {sheet === 'held' && (
        <ActionSheet title={t('pm_drafts')} onClose={() => setSheet('more')} backLabel={t('pm_return')}>
          {heldSales.length === 0 ? (
            <p className="py-6 text-center text-[16px] text-warm-gray">{t('pm_no_drafts')}</p>
          ) : (
            heldSales.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  onRestoreHeld(h.id);
                  setSheet(null);
                }}
                className="flex h-[60px] w-full items-center gap-3.5 rounded-2xl bg-ink/[0.05] px-5 text-left text-[17px] text-ink/80"
              >
                <PauseCircle size={22} className="shrink-0 text-rose" />
                <span className="flex-1 truncate">{h.label}</span>
                <span className="text-[15px] text-warm-gray">{h.count} {t('pcs_short')}</span>
              </button>
            ))
          )}
          {count > 0 && (
            <button
              type="button"
              onClick={() => {
                onHold();
                setSheet(null);
              }}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-medium text-rose"
            >
              {t('pm_hold_current')}
            </button>
          )}
        </ActionSheet>
      )}

      <Modal isOpen={sheet === 'bonus'} onClose={() => setSheet(null)} title={t('pm_bonus')} size="sm">
        <div className="space-y-3">
          <input
            autoFocus
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder={formatNumber(Math.min(bonusBalance, subtotal))}
            className="h-14 w-full rounded-2xl bg-ink/[0.06] px-4 text-[22px] font-semibold text-ink outline-none focus:ring-2 focus:ring-rose/40"
          />
          <SheetButton
            label={t('pm_apply')}
            onClick={() => {
              onBonus(draft);
              setSheet(null);
            }}
          />
        </div>
      </Modal>

      <Modal isOpen={sheet === 'close'} onClose={() => setSheet(null)} title={t('pm_close_shift')} size="sm">
        <div className="space-y-3">
          <label className="block px-1 text-[14px] text-warm-gray">{t('pm_actual_cash')}</label>
          <input
            autoFocus
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, ''))}
            className="h-14 w-full rounded-2xl bg-ink/[0.06] px-4 text-[22px] font-semibold text-ink outline-none focus:ring-2 focus:ring-rose/40"
          />
          <button
            type="button"
            disabled={draft === '' || isPending}
            onClick={async () => {
              await onCloseShift(Number(draft));
              setSheet(null);
            }}
            className="h-[56px] w-full rounded-2xl bg-danger text-[17px] font-semibold text-white disabled:opacity-40"
          >
            {t('pm_close_shift')}
          </button>
        </div>
      </Modal>
    </>
  );

  return (
    <div className="md:hidden">
      {cartScreen}
      {screen === 'checkout' && checkoutScreen}
      {variantGroup && (
        <VariantPickerSheet
          name={variantGroup.name}
          items={variantGroup.items}
          wholesale={wholesale}
          onClose={() => setVariantGroup(null)}
          onPick={(list) => {
            for (const p of list) onAdd(p);
            setVariantGroup(null);
            // Variant tanlandi — darhol savatga qaytamiz (bo'sh «Mahsulot qidiring» ekrani qolmasin)
            onSearch('');
            setSearchOpen(false);
            searchRef.current?.blur();
          }}
        />
      )}
      {payFor && (
        <PayAmountSheet
          title={paymentMethods.find((m) => m.code === payFor)?.display_name ?? payFor}
          remaining={Math.max(Math.round((total - paid + (amounts[payFor] ?? 0)) * 100) / 100, 0)}
          initial={amounts[payFor]}
          allowOver={payFor === 'naqd'}
          onClose={() => setPayFor(null)}
          onAdd={(v) => addAmount(payFor, v)}
        />
      )}
      {sheets}
      {page === 'customer' && (
        <CustomerPage
          onBack={() => setPage(null)}
          onPick={(c) => {
            onCustomer(c);
            setPage(null);
          }}
        />
      )}
      {page === 'seller' && (
        <SellerPage
          sellers={sellers}
          selectedId={seller?.id ?? null}
          onBack={() => setPage(null)}
          onPick={(x) => {
            setSeller(x);
            setPage(null);
          }}
        />
      )}
      {lineEdit && (
        <LineDiscountSheet
          line={lineEdit}
          onClose={() => setLineEdit(null)}
          onApply={(price) => {
            onLinePrice(lineEdit.productId, price);
            setLineEdit(null);
          }}
        />
      )}

      {page === 'discount' && (
        <DiscountPage
          initialMode={discountMode}
          initialValue={discountValue}
          subtotal={subtotal}
          onBack={() => setPage(null)}
          onApply={(m, v) => {
            onDiscount(m, v);
            setPage(null);
          }}
        />
      )}
      {page === 'note' && (
        <NotePage
          initial={note}
          onBack={() => setPage(null)}
          onApply={(v) => {
            setNote(v);
            setPage(null);
          }}
        />
      )}
      {page === 'promo' && (
        <PromoSheet
          initial={promoCode}
          onClose={() => setPage(null)}
          onApply={(v) => {
            onPromo(v);
            setPage(null);
          }}
        />
      )}
    </div>
  );
}

function SheetButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-[56px] w-full rounded-2xl bg-rose text-[17px] font-semibold text-white">
      {label}
    </button>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(e) => {
        e.preventDefault();
        onChange(!checked);
      }}
      className={`inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${
        checked ? 'bg-rose' : 'bg-ink/[0.16]'
      }`}
    >
      <span
        className={`block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-200 ${
          checked ? 'translate-x-[20px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function Thumb({ url, alt, size }: { url?: string | null; alt: string; size: number }) {
  return (
    <div
      className="shrink-0 overflow-hidden rounded-2xl border border-ink/[0.08] bg-ink/[0.04]"
      style={{ width: size, height: size }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          className="h-full w-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-warm-gray">
          <ImageOff size={18} />
        </div>
      )}
    </div>
  );
}

function ScannerIcon() {
  return (
    <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true" className="text-rose">
      {[1, 5, 8, 12, 15, 19, 23].map((x, i) => (
        <rect key={x} x={x} y="2" width={i % 3 === 0 ? 2.6 : 1.8} height="18" rx="0.9" fill="currentColor" />
      ))}
    </svg>
  );
}

function CashRegisterIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="10" width="18" height="10" rx="2" />
      <path d="M7 10V5h10v5M7 14h2M11 14h2M15 14h2M7 17h10" strokeLinecap="round" />
    </svg>
  );
}

function BarcodeArt() {
  const bars = [6, 3, 4, 8, 3, 5, 3, 7, 4, 3, 6, 3, 5, 8, 3, 4, 6, 3, 5, 3, 7, 4];
  let x = 0;
  return (
    <svg width="190" height="84" viewBox="0 0 190 84" aria-hidden="true">
      {bars.map((w, i) => {
        const rect = <rect key={i} x={x} y="0" width={w} height="84" className="fill-ink/[0.1]" />;
        x += w + 4;
        return rect;
      })}
    </svg>
  );
}

/** Billz uslubidagi pastdan chiqadigan amallar varag'i. */
function ActionSheet({
  title,
  onClose,
  backLabel,
  children,
}: {
  title: string;
  onClose: () => void;
  backLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[55] flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        className="relative rounded-t-[32px] bg-surface px-4 pt-7 animate-slide-up"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
      >
        <h3 className="mb-5 text-center text-[22px] font-bold text-ink">{title}</h3>
        <div className="space-y-3">{children}</div>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-[58px] w-full rounded-2xl bg-ink/[0.05] text-[17px] font-semibold text-ink/70"
        >
          {backLabel}
        </button>
      </div>
    </div>
  );
}

/** Variant tanlash: xususiyat bo'yicha chiplar (Rang → O'lcham). */
function VariantPickerSheet({
  name,
  items,
  wholesale,
  onClose,
  onPick,
}: {
  name: string;
  items: Product[];
  wholesale: boolean;
  onClose: () => void;
  /** Tanlangan variantlar (bir nechtasi bo'lishi mumkin) — har biri savatga 1 donadan */
  onPick: (list: Product[]) => void;
}) {
  const { t } = useTranslation();
  const optionNames = Array.from(new Set(items.flatMap((p) => Object.keys(p.variant_attributes ?? {}))));
  // Har doim bir nechtasini birdan belgilab savatga solish mumkin.
  // Bir nechta xususiyat bo'lsa (masalan, Model + Rang) — birinchi xususiyat bo'yicha guruhlanadi.
  const [picked, setPicked] = useState<string[]>([]);
  const price = (p: Product) => (wholesale && Number(p.wholesale_price) > 0 ? Number(p.wholesale_price) : Number(p.sale_price));
  const first = optionNames[0];
  const rest = optionNames.slice(1);
  const chipLabel = (p: Product) =>
    (rest.length ? rest.map((n) => p.variant_attributes?.[n]).filter(Boolean).join(' · ') : first ? p.variant_attributes?.[first] : null) || p.name_i18n.uz;
  const groups: { title: string | null; list: Product[] }[] = [];
  if (rest.length && first) {
    for (const p of items) {
      const k = p.variant_attributes?.[first] ?? '—';
      let g = groups.find((x) => x.title === k);
      if (!g) groups.push((g = { title: k, list: [] }));
      g.list.push(p);
    }
  } else groups.push({ title: null, list: items });
  const pickedList = items.filter((p) => picked.includes(p.id));
  const pickedSum = pickedList.reduce((t2, p) => t2 + price(p), 0);
  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <div className="fixed inset-0 z-[55] flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div className="relative max-h-[85vh] overflow-y-auto rounded-t-[32px] bg-surface px-5 pt-7 animate-slide-up" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}>
        <h3 className="text-center text-[21px] font-bold text-ink">{name}</h3>
        <p className="mt-1 text-center text-[14px] text-warm-gray">Bir nechtasini belgilashingiz mumkin</p>
        {!items.length && <p className="mt-6 text-center text-[15px] text-warm-gray">Omborda qolmagan</p>}
        <div className="mt-5 space-y-4">
          {groups.map((g) => (
            <div key={g.title ?? '_'}>
              {g.title && <p className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-warm-gray">{g.title}</p>}
              <div className="flex flex-wrap gap-2">
                {g.list.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggle(p.id)}
                      className={`flex h-11 min-w-[52px] items-center gap-1.5 rounded-xl px-4 text-[16px] font-semibold transition ${
                        on ? 'bg-rose text-white' : 'bg-ink/[0.06] text-ink/80'
                      }`}
                    >
                      {on && <Check size={16} strokeWidth={3} />}
                      {chipLabel(p)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="sticky bottom-0 -mx-5 mt-6 grid grid-cols-2 gap-3 bg-surface px-5 pt-2">
          <button type="button" onClick={onClose} className="h-[58px] rounded-full bg-ink/[0.06] text-[17px] font-semibold text-ink/75">
            {t('cancel_btn')}
          </button>
          <button
            type="button"
            disabled={!pickedList.length}
            onClick={() => pickedList.length && onPick(pickedList)}
            className="h-[58px] rounded-full bg-rose px-3 text-[16px] font-semibold leading-tight text-white disabled:opacity-40"
          >
            {pickedList.length ? `${pickedList.length} ta · ${formatNumber(pickedSum)} UZS` : 'Tanlang'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Savatdagi mahsulotga qo'lda chegirma (Billz uslubida): % — asl narxdan minus; UZS — yozilgan summa yangi narx */
function LineDiscountSheet({ line, onClose, onApply }: { line: MobileCartLine; onClose: () => void; onApply: (price: number) => void }) {
  const { t } = useTranslation();
  const base = line.basePrice && line.basePrice > 0 ? line.basePrice : line.price;
  const [mode, setMode] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState('');
  const n = Number(value);
  const ok = value !== '' && Number.isFinite(n) && n >= 0 && (mode === 'amount' || n <= 100);
  const preview = ok ? (mode === 'percent' ? base * (1 - n / 100) : n) : null;
  const vv = useVisualViewport();
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" style={vv ? { top: vv.top, height: vv.height, bottom: 'auto' } : undefined}>
      <button type="button" aria-label={t('cancel')} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('pos_line_disc_title')}
        className="relative max-h-full w-full max-w-lg overflow-y-auto rounded-t-[32px] bg-surface px-5 pt-7"
        style={{ paddingBottom: vv ? 16 : 'max(env(safe-area-inset-bottom), 20px)' }}
      >
        <h3 className="text-center text-[24px] font-bold text-ink">{t('pos_line_disc_title')}</h3>
        <p className="mt-1 text-center text-[16px] text-warm-gray">{t('pos_line_disc_sub')}</p>
        <p className="mt-1 line-clamp-1 text-center text-[14px] text-warm-gray">
          {line.name} · {formatNumber(base)} UZS
        </p>
        <div className="mt-5 flex gap-2.5">
          <input
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
            placeholder={mode === 'percent' ? t('pos_line_disc_pct') : t('pos_line_disc_amt')}
            className="h-14 min-w-0 flex-1 rounded-2xl border-2 border-ink/10 bg-ink/[0.04] px-4 text-[18px] font-data outline-none focus:border-rose"
          />
          <div className="grid w-[132px] shrink-0 grid-cols-2 rounded-2xl bg-ink/[0.06] p-1">
            {(['percent', 'amount'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setValue('');
                }}
                className={`rounded-xl text-[15px] font-semibold ${mode === m ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.08)]' : 'text-ink/60'}`}
              >
                {m === 'percent' ? '%' : 'UZS'}
              </button>
            ))}
          </div>
        </div>
        {mode === 'percent' && (
          <div className="mt-3 grid grid-cols-4 gap-2">
            {[15, 30, 50, 75].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setValue(String(p))}
                className={`h-10 rounded-full border text-[15px] font-semibold ${value === String(p) ? 'border-rose bg-rose text-white' : 'border-ink/10 bg-ink/[0.04] text-rose'}`}
              >
                {p}%
              </button>
            ))}
          </div>
        )}
        {preview != null && (
          <p className="mt-3 text-center text-[15px] text-ink">
            → <span className="font-data font-semibold text-rose">{formatNumber(Math.round(preview))} UZS</span>
          </p>
        )}
        {Math.abs(base - line.price) > 0.009 && (
          <button type="button" onClick={() => onApply(base)} className="mt-3 w-full text-center text-[14px] font-medium text-rose">
            {t('pos_line_disc_reset')}
          </button>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="h-14 rounded-2xl bg-ink/[0.06] text-[17px] font-semibold text-ink/80">
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={!ok}
            onClick={() => preview != null && onApply(Math.round(preview))}
            className="h-14 rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
          >
            {t('save')}
          </button>
        </div>
      </div>
    </div>
  );
}
