'use client';

import { useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import { AccountSheet } from '@/components/account/account-sheet';
import { CustomerPicker } from '@/components/pos/customer-picker';
import { Modal } from '@/components/ui/modal';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';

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
  coverImageUrl?: string | null;
};

export type MobileCartLine = {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string | null;
  barcode?: string | null;
  sku?: string;
};

type PaymentMethod = { id: string; code: string; display_name: string };
type SelectedCustomer = { id: string; fullName: string; phone: string; bonusBalance: number };
export type MobilePayment = { payment_type: string; amount: number };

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
  onAdd,
  onQty,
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
}: {
  cart: MobileCartLine[];
  products: Product[];
  wholesale: boolean;
  search: string;
  onSearch: (v: string) => void;
  onAdd: (p: Product) => void;
  onQty: (productId: string, qty: number) => void;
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
  onSubmit: (payments: MobilePayment[]) => Promise<boolean>;
  heldSales: { id: string; count: number; label: string }[];
  onHold: () => void;
  onRestoreHeld: (id: string) => void;
  onToggleWholesale: () => void;
  onCloseShift: (cash: number) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [screen, setScreen] = useState<'cart' | 'checkout'>('cart');
  const [tab, setTab] = useState<'details' | 'payment'>('details');
  const [sheet, setSheet] = useState<null | 'more' | 'customer' | 'discount' | 'promo' | 'bonus' | 'close'>(null);
  const [draft, setDraft] = useState('');
  const [draftMode, setDraftMode] = useState<'percent' | 'amount'>('percent');
  const [txNo, setTxNo] = useState('');

  // To'lov holati
  const [mixed, setMixed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [tendered, setTendered] = useState('');
  const [debt, setDebt] = useState(false);
  const [paidNow, setPaidNow] = useState('');

  const count = cart.reduce((s, l) => s + l.quantity, 0);

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.sku.toLowerCase().includes(q) ||
          (p.barcode ?? '').toLowerCase().includes(q) ||
          p.name_i18n.uz?.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [products, search]);

  const mixedPaid = Object.values(amounts).reduce((s, v) => s + (Number(v) || 0), 0);
  const singlePaid = debt && paidNow !== '' ? Math.min(Math.max(Number(paidNow) || 0, 0), total) : total;
  const paid = mixed ? mixedPaid : selected ? singlePaid : 0;
  const due = Math.round((total - paid) * 100) / 100;
  const canPay =
    !isPending &&
    cart.length > 0 &&
    (mixed ? Object.keys(amounts).length > 0 : !!selected) &&
    (due <= 0.01 || (debt && !!customer));
  const selectedIsCash = !mixed && selected === 'naqd';
  const change = selectedIsCash && tendered ? Number(tendered) - total : null;

  function resetPayment() {
    setMixed(false);
    setSelected(null);
    setAmounts({});
    setTendered('');
    setDebt(false);
    setPaidNow('');
  }

  function openCheckout() {
    if (cart.length === 0) return;
    setTxNo(String(Date.now()).slice(-12));
    setTab('details');
    resetPayment();
    setScreen('checkout');
  }

  function tapMethod(code: string) {
    if (!mixed) {
      setSelected(code);
      return;
    }
    setAmounts((prev) => {
      if (code in prev) return prev;
      const left = Math.max(Math.round((total - mixedPaid) * 100) / 100, 0);
      return { ...prev, [code]: left > 0 ? String(left) : '' };
    });
  }

  async function pay() {
    const payments: MobilePayment[] = mixed
      ? Object.entries(amounts)
          .map(([code, v]) => ({ payment_type: code, amount: Number(v) || 0 }))
          .filter((p) => p.amount > 0)
      : selected
        ? [{ payment_type: selected, amount: singlePaid }]
        : [];
    const ok = await onSubmit(payments);
    if (ok) {
      resetPayment();
      setScreen('cart');
    }
  }

  async function clearCart() {
    if (await confirmDialog(t('pm_clear_cart'), { confirmText: t('pm_delete'), destructive: true })) onClearCart();
  }

  // -------------------------------------------------------------- SAVAT
  const cartScreen = (
    <div className="-mx-4 -mt-4 flex min-h-[calc(100dvh-68px)] flex-col">
      <style>{'@media (max-width: 767px) { [data-topbar] { display: none; } }'}</style>

      <header
        className="rounded-b-[24px] bg-surface px-5 pb-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="text-[30px] font-bold tracking-tight text-ink">{t('pm_cart')}</h1>
            <button
              type="button"
              onClick={count > 0 ? clearCart : undefined}
              className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-full bg-ink/[0.06] px-3.5 text-[20px] font-semibold"
              aria-label={count > 0 ? t('pm_clear_cart') : undefined}
            >
              <span className={count > 0 ? 'text-rose' : 'text-warm-gray'}>{count}</span>
              {count > 0 && <Trash2 size={20} className="text-danger" fill="currentColor" strokeWidth={1.5} stroke="white" />}
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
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

        <div className="relative mt-3.5">
          <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={t('pm_search')}
            className="h-[52px] w-full rounded-2xl bg-ink/[0.06] pl-12 pr-4 text-[17px] text-ink outline-none placeholder:text-warm-gray/80 focus:bg-ink/[0.08]"
          />
        </div>
      </header>

      <div className="flex-1 space-y-3 px-3 pb-40 pt-3">
        {search.trim() ? (
          <div className="overflow-hidden rounded-[22px] bg-surface">
            {results.length === 0 ? (
              <p className="px-5 py-8 text-center text-[15px] text-warm-gray">{t('pm_not_found')}</p>
            ) : (
              <ul className="divide-y divide-ink/[0.06]">
                {results.map((p) => {
                  const price = wholesale && Number(p.wholesale_price) > 0 ? Number(p.wholesale_price) : Number(p.sale_price);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onAdd(p);
                          onSearch('');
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
        ) : cart.length === 0 ? (
          <div className="flex min-h-[52vh] flex-col items-center justify-center rounded-[24px] bg-surface px-8 text-center">
            <BarcodeArt />
            <p className="mt-8 text-[22px] font-bold text-ink">{t('pos_cart_empty_title')}</p>
            <p className="mt-2 text-[16px] leading-snug text-warm-gray">{t('pos_cart_empty_hint')}</p>
          </div>
        ) : (
          cart.map((l) => (
            <SwipeRow key={l.productId} onDelete={() => onQty(l.productId, 0)} deleteLabel={t('pm_delete')}>
              <div className="flex items-center gap-3 px-4 py-4">
                <Thumb url={l.imageUrl} alt={l.name} size={72} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[17px] font-semibold leading-snug text-ink">{l.name}</p>
                  <Money value={l.price} className="mt-0.5 block text-[16px] font-medium text-rose" />
                  <p className="truncate text-[14px] text-warm-gray">
                    {[l.barcode, l.sku].filter(Boolean).join(' / ')}
                  </p>
                </div>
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
      </div>

      {/* Pastki amallar: Skaner + jami summa */}
      <div
        className="fixed inset-x-0 z-30 rounded-t-[28px] bg-surface px-4 pb-3 pt-4 shadow-[0_-6px_24px_rgba(0,0,0,0.05)]"
        style={{ bottom: 'calc(68px + env(safe-area-inset-bottom))' }}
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
          {cart.length > 0 && (
            <button
              type="button"
              onClick={openCheckout}
              className="flex h-[60px] flex-1 items-center justify-center rounded-full bg-rose text-[18px] font-semibold text-white active:scale-[0.98]"
            >
              <Money value={total} />
            </button>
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
              onClick={() => setSheet('customer')}
              onClear={() => onCustomer(null)}
            />
            <DetailRow icon={<CashRegisterIcon />} title={t('pm_seller')} value={cashierName} actionLabel="" />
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
              onClick={() => {
                setDraftMode(discountMode);
                setDraft(discountValue);
                setSheet('discount');
              }}
              onClear={() => onDiscount(discountMode, '')}
            />
            <DetailRow
              icon={<Tag size={24} fill="currentColor" stroke="white" />}
              title={t('pm_promo')}
              value={promoCode || null}
              actionLabel={t('pm_add')}
              onClick={() => {
                setDraft(promoCode);
                setSheet('promo');
              }}
              onClear={() => onPromo('')}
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
                  setSelected(null);
                  setAmounts({});
                }}
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {paymentMethods.map((pm) => {
                const active = mixed ? pm.code in amounts : selected === pm.code;
                return (
                  <div
                    key={pm.id}
                    className={`rounded-2xl border-2 transition ${
                      active ? 'border-rose bg-rose/[0.06]' : 'border-transparent bg-ink/[0.05]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => tapMethod(pm.code)}
                      className="flex min-h-[96px] w-full flex-col items-center justify-center gap-2 px-2 py-3"
                    >
                      {pm.code === 'naqd' ? (
                        <Banknote size={24} className="text-rose" />
                      ) : (
                        <CreditCard size={24} className="text-rose" />
                      )}
                      <span className="text-center text-[16px] font-semibold leading-tight text-ink">{pm.display_name}</span>
                    </button>
                    {mixed && pm.code in amounts && (
                      <div className="flex items-center gap-1 px-2.5 pb-2.5">
                        <input
                          inputMode="decimal"
                          value={amounts[pm.code]}
                          onChange={(e) => setAmounts({ ...amounts, [pm.code]: e.target.value.replace(/[^\d.]/g, '') })}
                          className="h-10 min-w-0 flex-1 rounded-xl bg-surface px-2.5 text-right text-[16px] font-semibold text-ink outline-none ring-1 ring-ink/10 focus:ring-rose/50"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...amounts };
                            delete next[pm.code];
                            setAmounts(next);
                          }}
                          className="flex h-10 w-8 items-center justify-center text-warm-gray"
                          aria-label={t('pm_remove')}
                        >
                          <XCircle size={18} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {selectedIsCash && (
              <div className="space-y-2 rounded-2xl bg-ink/[0.05] p-4">
                <label className="block text-[14px] font-medium text-warm-gray">{t('pm_tendered')}</label>
                <input
                  inputMode="decimal"
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value.replace(/[^\d.]/g, ''))}
                  placeholder={formatNumber(total)}
                  className="h-12 w-full rounded-xl bg-surface px-3.5 text-[18px] font-semibold text-ink outline-none ring-1 ring-ink/10 focus:ring-rose/50"
                />
                {change !== null && (
                  <div className="flex justify-between text-[17px] font-semibold">
                    <span className="text-warm-gray">{t('pm_change')}</span>
                    <span className={change >= 0 ? 'text-sage' : 'text-danger'}>
                      {formatNumber(Math.abs(change))} {UZS}
                    </span>
                  </div>
                )}
              </div>
            )}

            {customer && (
              <div className="space-y-2 rounded-2xl bg-ink/[0.05] p-4">
                <label className="flex items-center justify-between gap-3">
                  <span>
                    <span className="block text-[16px] font-medium text-ink">{t('pm_debt')}</span>
                    <span className="block text-[13px] text-warm-gray">{t('pm_debt_hint')}</span>
                  </span>
                  <Toggle
                    checked={debt}
                    onChange={(v) => {
                      setDebt(v);
                      setPaidNow('');
                    }}
                  />
                </label>
                {debt && !mixed && (
                  <input
                    inputMode="decimal"
                    value={paidNow}
                    onChange={(e) => setPaidNow(e.target.value.replace(/[^\d.]/g, ''))}
                    placeholder={`${t('pm_amount')}: ${formatNumber(total)}`}
                    className="h-12 w-full rounded-xl bg-surface px-3.5 text-[17px] font-semibold text-ink outline-none ring-1 ring-ink/10 focus:ring-rose/50"
                  />
                )}
              </div>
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
      <Modal isOpen={sheet === 'more'} onClose={() => setSheet(null)} title={t('pm_cart')} size="sm">
        <div className="space-y-2">
          {heldSales.length > 0 && (
            <div className="overflow-hidden rounded-2xl bg-ink/[0.04]">
              <p className="px-4 pt-3 text-[13px] font-semibold uppercase tracking-wide text-warm-gray">{t('pm_held')}</p>
              {heldSales.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    onRestoreHeld(h.id);
                    setSheet(null);
                  }}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-[16px] text-ink"
                >
                  <span className="truncate">{h.label}</span>
                  <span className="text-warm-gray">{h.count}</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              onToggleWholesale();
              setSheet(null);
            }}
            className="flex h-14 w-full items-center justify-between rounded-2xl bg-ink/[0.04] px-4 text-[16px] text-ink"
          >
            <span className="flex items-center gap-3">
              <Percent size={20} className="text-rose" />
              {t('pm_wholesale')}
            </span>
            {wholesale && <Check size={20} className="text-rose" />}
          </button>
          {count > 0 && (
            <button
              type="button"
              onClick={() => {
                onHold();
                setSheet(null);
              }}
              className="flex h-14 w-full items-center gap-3 rounded-2xl bg-ink/[0.04] px-4 text-[16px] text-ink"
            >
              <PauseCircle size={20} className="text-rose" />
              {t('pm_hold')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setDraft('');
              setSheet('close');
            }}
            className="flex h-14 w-full items-center gap-3 rounded-2xl bg-danger/[0.08] px-4 text-[16px] font-medium text-danger"
          >
            <LogOut size={20} />
            {t('pm_close_shift')}
          </button>
        </div>
      </Modal>

      <Modal isOpen={sheet === 'customer'} onClose={() => setSheet(null)} title={t('pm_customer')} size="sm">
        <CustomerPicker
          selected={customer}
          onSelect={(c) => {
            onCustomer(c);
            setSheet(null);
          }}
          onClear={() => onCustomer(null)}
        />
      </Modal>

      <Modal isOpen={sheet === 'discount'} onClose={() => setSheet(null)} title={t('pm_discount')} size="sm">
        <div className="space-y-3">
          <div className="grid grid-cols-2 rounded-full bg-ink/[0.06] p-1">
            {(['percent', 'amount'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDraftMode(m)}
                className={`h-10 rounded-full text-[15px] font-medium ${draftMode === m ? 'bg-surface text-ink shadow' : 'text-warm-gray'}`}
              >
                {m === 'percent' ? `${t('pm_percent')} %` : `${t('pm_amount')} ${UZS}`}
              </button>
            ))}
          </div>
          <input
            autoFocus
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, ''))}
            className="h-14 w-full rounded-2xl bg-ink/[0.06] px-4 text-[22px] font-semibold text-ink outline-none focus:ring-2 focus:ring-rose/40"
          />
          {draftMode === 'percent' && (
            <div className="grid grid-cols-4 gap-2">
              {[3, 5, 10, 15].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDraft(String(p))}
                  className={`h-11 rounded-xl text-[15px] font-semibold ${draft === String(p) ? 'bg-rose text-white' : 'bg-ink/[0.06] text-ink'}`}
                >
                  {p}%
                </button>
              ))}
            </div>
          )}
          <SheetButton
            label={t('pm_apply')}
            onClick={() => {
              onDiscount(draftMode, draft);
              setSheet(null);
            }}
          />
        </div>
      </Modal>

      <Modal isOpen={sheet === 'promo'} onClose={() => setSheet(null)} title={t('pm_promo')} size="sm">
        <div className="space-y-3">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value.toUpperCase())}
            className="h-14 w-full rounded-2xl bg-ink/[0.06] px-4 text-[20px] font-semibold uppercase tracking-wide text-ink outline-none focus:ring-2 focus:ring-rose/40"
          />
          <SheetButton
            label={t('pm_apply')}
            onClick={() => {
              onPromo(draft.trim());
              setSheet(null);
            }}
          />
        </div>
      </Modal>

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
      {sheets}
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
        <img src={url} alt={alt} className="h-full w-full object-cover" />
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
