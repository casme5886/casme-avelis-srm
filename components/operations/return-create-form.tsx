'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, Check, Minus, Plus, Search, Loader2, PackageX, X } from 'lucide-react';
import { exchangeSaleAction, searchExchangeProductsAction } from '@/lib/actions/exchange';
import { findOrderForReturnAction } from '@/lib/actions/operations';
import { submitReturnAction } from '@/lib/actions/warehouse';
import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { isStaleVersionError } from '@/components/version-watcher';
import { formatNumber } from '@/lib/utils/format';

type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  price: number;
  subtotal: number;
  already_returned: number;
  products: { sku: string; barcode?: string | null; name_i18n: { uz: string } };
};

type Order = {
  id: string;
  order_number: string;
  channel: string;
  status: string;
  created_at: string;
  total_amount: number;
  customers: { full_name: string | null; phone: string | null } | null;
  payments: { payment_type: string; amount: number }[];
  order_items: OrderItem[];
};

const CARD = 'rounded-[24px] bg-surface';
const REASONS = ['rt_reason_disliked', 'rt_reason_defect', 'rt_reason_wrong', 'rt_reason_other'] as const;

/** Qaytarish (Billz uslubi): sotuvni topish → qaytariladigan mahsulotlar va sonini tanlash → summa avtomatik. */
export function ReturnCreateForm({
  initialOrderNumber,
  paymentMethods = [],
  mode = 'return',
}: {
  initialOrderNumber?: string;
  paymentMethods?: { code: string; display_name: string }[];
  /** 'exchange' — qaytarilgan mahsulot o'rniga boshqasini berish */
  mode?: 'return' | 'exchange';
} = {}) {
  const isExchange = mode === 'exchange';
  const router = useRouter();
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber ?? '');
  const [order, setOrder] = useState<Order | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [refund, setRefund] = useState<string>('');
  const [refundTouched, setRefundTouched] = useState(false);
  const [method, setMethod] = useState('naqd');
  const [reasonKey, setReasonKey] = useState<(typeof REASONS)[number]>('rt_reason_disliked');
  const [reasonText, setReasonText] = useState('');
  const [isResellable, setIsResellable] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Almashtirish: o'rniga beriladigan mahsulotlar
  type NewItem = { id: string; name: string; price: number; stock: number | null; qty: number };
  const [newItems, setNewItems] = useState<NewItem[]>([]);
  const [pq, setPq] = useState('');
  const [presults, setPresults] = useState<{ id: string; name: string; sku: string | null; price: number; stock: number | null }[]>([]);
  const [psearching, setPsearching] = useState(false);
  const [diffMethod, setDiffMethod] = useState('naqd');

  const pmName = (code: string) => paymentMethods.find((p) => p.code === code)?.display_name ?? (code === 'almashtirish' ? 'Almashtirish' : code);

  async function handleSearch(num?: string) {
    const q = (num ?? orderNumber).trim();
    setSearchError(null);
    setOrder(null);
    setQty({});
    setRefundTouched(false);
    if (!q) return;
    setIsSearching(true);
    try {
      const result = (await findOrderForReturnAction(q)) as unknown as Order | null;
      if (!result) {
        setSearchError(t('order_not_found_by_number'));
      } else {
        setOrder(result);
        const pays = (result.payments ?? []).filter((p) => Number(p.amount) > 0);
        if (pays.length) setMethod(pays.sort((a, b) => Number(b.amount) - Number(a.amount))[0].payment_type);
        // Bitta mahsulot bo'lsa — darhol tanlab qo'yamiz
        const open = result.order_items.filter((i) => Number(i.quantity) - Number(i.already_returned) > 0);
        if (open.length === 1) setQty({ [open[0].id]: 1 });
      }
    } catch (e) {
      setSearchError(e instanceof Error ? e.message : t('search_error'));
    } finally {
      setIsSearching(false);
    }
  }

  useEffect(() => {
    if (initialOrderNumber) void handleSearch(initialOrderNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isExchange) return;
    const q = pq.trim();
    if (q.length < 2) {
      setPresults([]);
      return;
    }
    let alive = true;
    setPsearching(true);
    const h = setTimeout(async () => {
      try {
        const r = await searchExchangeProductsAction(q, order?.id);
        if (alive) setPresults(r);
      } catch {
        if (alive) setPresults([]);
      } finally {
        if (alive) setPsearching(false);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [pq, isExchange, order?.id]);

  function addNewItem(p: { id: string; name: string; price: number; stock: number | null }) {
    setNewItems((list) => {
      const ex = list.find((x) => x.id === p.id);
      if (ex) return list.map((x) => (x.id === p.id ? { ...x, qty: x.qty + 1 } : x));
      return [...list, { ...p, qty: 1 }];
    });
    setPq('');
    setPresults([]);
  }
  function setNewQty(id: string, v: number) {
    setNewItems((list) => (v <= 0 ? list.filter((x) => x.id !== id) : list.map((x) => (x.id === id ? { ...x, qty: v } : x))));
  }

  // Chekdagi umumiy chegirma har bir mahsulotga mutanosib taqsimlanadi
  const k = useMemo(() => {
    if (!order) return 1;
    const sum = order.order_items.reduce((a, i) => a + Number(i.subtotal ?? Number(i.price) * Number(i.quantity)), 0);
    return sum > 0 ? Number(order.total_amount) / sum : 1;
  }, [order]);
  const unitPaid = (i: OrderItem) => (Number(i.subtotal ?? Number(i.price) * Number(i.quantity)) / Math.max(1, Number(i.quantity))) * k;

  const selected = useMemo(
    () => (order?.order_items ?? []).filter((i) => (qty[i.id] ?? 0) > 0),
    [order, qty]
  );
  const autoRefund = Math.round(selected.reduce((a, i) => a + unitPaid(i) * (qty[i.id] ?? 0), 0));
  const totalQty = selected.reduce((a, i) => a + (qty[i.id] ?? 0), 0);

  // Pul qaytarish summasi avtomatik qo'yilmaydi: yozilmasa — pul qaytarilmaydi.
  // Hisoblangan summa pastda taklif sifatida ko'rinadi (bosilsa qo'yiladi).
  useEffect(() => {
    if (!refundTouched) setRefund('');
  }, [autoRefund, refundTouched]);

  function setItemQty(i: OrderItem, v: number) {
    const max = Number(i.quantity) - Number(i.already_returned);
    setQty((m) => ({ ...m, [i.id]: Math.max(0, Math.min(max, v)) }));
  }

  const newTotal = newItems.reduce((a, x) => a + x.price * x.qty, 0);
  const diff = Math.round(newTotal - autoRefund);

  async function submitExchange() {
    setSubmitError(null);
    if (!order || selected.length === 0) return setSubmitError(t('rt_pick_items'));
    if (newItems.length === 0) return setSubmitError("O'rniga beriladigan mahsulotni tanlang");
    setIsSubmitting(true);
    try {
      const r = await exchangeSaleAction({
        orderId: order.id,
        orderNumber: order.order_number,
        returns: selected.map((i) => ({ orderItemId: i.id, quantity: qty[i.id] ?? 0, value: unitPaid(i) * (qty[i.id] ?? 0) })),
        newItems: newItems.map((x) => ({ product_id: x.id, quantity: x.qty })),
        diffPaymentType: diffMethod,
        reason: ['Almashtirish', t(reasonKey), reasonText.trim()].filter(Boolean).join(': '),
        isResellable,
      });
      if ('error' in r) {
        setSubmitError(r.error);
        setIsSubmitting(false);
        router.refresh();
        return;
      }
      showToast(r.newOrderNumber ? `Almashtirildi — yangi sotuv #${r.newOrderNumber}` : 'Almashtirildi', 'success');
      router.replace('/transactions');
      setTimeout(() => router.refresh(), 150);
    } catch (e) {
      if (isStaleVersionError(e)) {
        setSubmitError(t('app_updated_reload'));
        setTimeout(() => window.location.reload(), 1200);
        return;
      }
      setSubmitError(e instanceof Error ? e.message : 'Almashtirishda xatolik');
      setIsSubmitting(false);
    }
  }

  async function submit() {
    if (isExchange) return submitExchange();
    setSubmitError(null);
    if (!order || selected.length === 0) {
      setSubmitError(t('rt_pick_items'));
      return;
    }
    const reason = [t(reasonKey), reasonText.trim()].filter(Boolean).join(': ');
    const refundTotal = Math.max(0, Number(refund) || 0);
    setIsSubmitting(true);
    try {
      // Pul qaytarish summasi tanlangan mahsulotlarga ularning qiymatiga qarab taqsimlanadi
      const values = selected.map((i) => unitPaid(i) * (qty[i.id] ?? 0));
      const valSum = values.reduce((a, b) => a + b, 0) || 1;
      let left = refundTotal;
      let lastId: unknown = null;
      for (let n = 0; n < selected.length; n++) {
        const i = selected[n];
        const share = n === selected.length - 1 ? left : Math.round((refundTotal * values[n]) / valSum);
        left -= share;
        const r = await submitReturnAction({
          orderItemId: i.id,
          quantity: qty[i.id],
          reason,
          isResellable,
          refundAmount: Math.max(0, share),
          refundPaymentType: method,
        });
        if ('error' in r) {
          setSubmitError(r.error);
          setIsSubmitting(false);
          router.refresh();
          return;
        }
        lastId = r.id;
      }
      showToast(t('rt_done'), 'success');
      if (initialOrderNumber && window.history.length > 1) {
        router.back();
        setTimeout(() => router.refresh(), 150);
      } else {
        router.replace(lastId ? `/returns/${lastId}` : '/returns?view=history');
      }
    } catch (e) {
      if (isStaleVersionError(e)) {
        setSubmitError(t('app_updated_reload'));
        setTimeout(() => window.location.reload(), 1200);
        return;
      }
      setSubmitError(e instanceof Error ? e.message : t('return_register_error'));
      setIsSubmitting(false);
    }
  }

  const payTypes = Array.from(new Set([...(order?.payments ?? []).map((p) => p.payment_type), 'naqd']));

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-40 sm:mx-auto sm:mt-0 sm:max-w-xl">
      <div
        data-own-header
        className="flex items-center justify-between rounded-b-[24px] bg-surface px-5 pb-4 sm:rounded-[24px]"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}
      >
        <button type="button" onClick={() => router.back()} className="text-[17px] text-ink/70">
          {t('close')}
        </button>
        <p className="text-[18px] font-semibold text-ink">{isExchange ? 'Almashtirish' : t('new_return_title')}</p>
        <span className="w-12" />
      </div>

      {/* Sotuvni topish */}
      <section className={CARD + ' p-4'}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSearch();
          }}
          className="flex h-14 items-center overflow-hidden rounded-2xl bg-ink/[0.045] focus-within:ring-2 focus-within:ring-rose/30"
        >
          <Search size={20} className="ml-4 shrink-0 text-warm-gray" />
          <input type="search"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder={t('rt_order_placeholder')}
            inputMode="text"
            autoCapitalize="characters"
            className="h-full min-w-0 flex-1 bg-transparent px-3 font-data text-[16px] text-ink outline-none placeholder:font-sans placeholder:text-warm-gray/80"
          />
          <button type="submit" disabled={isSearching} className="h-full shrink-0 px-5 text-[16px] font-semibold text-rose disabled:opacity-60">
            {isSearching ? <Loader2 size={18} className="animate-spin" /> : t('search')}
          </button>
        </form>
        {searchError && <p className="mt-2 px-1 text-sm text-red-700">{searchError}</p>}
      </section>

      {order && (
        <>
          {/* Sotuv haqida */}
          <section className={CARD + ' space-y-1 px-5 py-4'}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[20px] font-bold text-ink">
                {t('sale_word')} <span className="font-data">#{order.order_number}</span>
              </p>
              <p className="shrink-0 font-data text-[17px] font-semibold text-rose">{formatNumber(Number(order.total_amount))} UZS</p>
            </div>
            <p className="text-[14px] text-warm-gray">
              {new Date(order.created_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}
              {order.customers ? ` · ${order.customers.full_name || order.customers.phone}` : ''}
            </p>
            {order.status !== 'completed' && <p className="pt-1 text-sm text-amber">{t('rt_not_completed')}</p>}
          </section>

          {/* Mahsulotlar */}
          <section className={CARD}>
            <p className="border-b border-ink/[0.06] px-5 py-4 text-[22px] font-bold text-ink">{isExchange ? 'Qaysi mahsulot qaytadi' : t('rt_what_returns')}</p>
            <ul className="divide-y divide-ink/[0.06]">
              {order.order_items.map((i) => {
                const max = Number(i.quantity) - Number(i.already_returned);
                const q = qty[i.id] ?? 0;
                const on = q > 0;
                const done = max <= 0;
                return (
                  <li key={i.id} className={`flex items-center gap-3 px-4 py-3 ${done ? 'opacity-50' : ''}`}>
                    <button
                      type="button"
                      disabled={done}
                      onClick={() => setItemQty(i, on ? 0 : 1)}
                      aria-label="select"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${on ? 'bg-rose text-white' : 'border-2 border-ink/15'}`}
                    >
                      {on && <Check size={16} strokeWidth={3} />}
                    </button>
                    <button type="button" disabled={done} onClick={() => setItemQty(i, on ? 0 : 1)} className="min-w-0 flex-1 text-left">
                      <p className="line-clamp-2 text-[15px] font-semibold text-ink">{i.products?.name_i18n?.uz ?? '—'}</p>
                      <p className="mt-0.5 font-data text-[14px] text-rose">{formatNumber(Math.round(unitPaid(i)))} UZS</p>
                      <p className="text-[12px] text-warm-gray">
                        {done
                          ? t('rt_all_returned')
                          : `${t('sold_label')}: ${formatNumber(Number(i.quantity))}${Number(i.already_returned) ? ` · ${t('rt_returned_before')}: ${formatNumber(Number(i.already_returned))}` : ''}`}
                      </p>
                    </button>
                    {!done && (
                      <div className={`flex shrink-0 items-center rounded-2xl ${on ? 'bg-rose/[0.08]' : 'bg-ink/[0.045]'}`}>
                        <button type="button" onClick={() => setItemQty(i, q - 1)} disabled={q <= 0} className="flex h-11 w-10 items-center justify-center text-ink/70 disabled:opacity-30">
                          <Minus size={18} />
                        </button>
                        <span className="min-w-[2ch] text-center font-data text-[17px] font-semibold text-ink">{q}</span>
                        <button type="button" onClick={() => setItemQty(i, q + 1)} disabled={q >= max} className="flex h-11 w-10 items-center justify-center text-rose disabled:opacity-30">
                          <Plus size={18} />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {order.order_items.length > 1 && (
              <div className="flex gap-2 border-t border-ink/[0.06] px-4 py-3">
                <button
                  type="button"
                  onClick={() => order.order_items.forEach((i) => setItemQty(i, Number(i.quantity) - Number(i.already_returned)))}
                  className="h-10 flex-1 rounded-xl bg-ink/[0.045] text-[14px] font-medium text-rose"
                >
                  {t('rt_select_all')}
                </button>
                <button type="button" onClick={() => setQty({})} className="h-10 flex-1 rounded-xl bg-ink/[0.045] text-[14px] font-medium text-ink/70">
                  {t('rt_clear')}
                </button>
              </div>
            )}
          </section>

          {isExchange && (
            <>
              <section className={CARD}>
                <p className="border-b border-ink/[0.06] px-5 py-4 text-[22px] font-bold text-ink">O&apos;rniga nima beriladi</p>
                <div className="p-4">
                  <div className="flex h-14 items-center overflow-hidden rounded-2xl bg-ink/[0.045] focus-within:ring-2 focus-within:ring-rose/30">
                    <Search size={20} className="ml-4 shrink-0 text-warm-gray" />
                    <input
                      type="search"
                      value={pq}
                      onChange={(e) => setPq(e.target.value)}
                      placeholder="Mahsulot nomi, SKU yoki shtrix-kod"
                      className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] text-ink outline-none placeholder:text-warm-gray/80"
                    />
                    {psearching && <Loader2 size={18} className="mr-4 animate-spin text-warm-gray" />}
                  </div>
                  {presults.length > 0 && (
                    <ul className="mt-2 max-h-72 divide-y divide-ink/[0.06] overflow-y-auto rounded-2xl border border-ink/[0.08]">
                      {presults.map((p) => {
                        const out = p.stock != null && p.stock <= 0;
                        return (
                          <li key={p.id}>
                            <button
                              type="button"
                              disabled={out}
                              onClick={() => addNewItem(p)}
                              className="flex w-full items-center gap-3 px-4 py-3 text-left disabled:opacity-45"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="line-clamp-2 block text-[15px] font-semibold text-ink">{p.name}</span>
                                <span className="block text-[12px] text-warm-gray">
                                  {[p.sku, p.stock != null ? `qoldiq: ${formatNumber(p.stock)}` : null].filter(Boolean).join(' · ')}
                                </span>
                              </span>
                              <span className="shrink-0 font-data text-[15px] font-semibold text-rose">{formatNumber(p.price)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                {newItems.length > 0 && (
                  <ul className="divide-y divide-ink/[0.06] border-t border-ink/[0.06]">
                    {newItems.map((x) => (
                      <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                        <button type="button" onClick={() => setNewQty(x.id, 0)} aria-label="remove" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-ink/60">
                          <X size={16} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[15px] font-semibold text-ink">{x.name}</p>
                          <p className="font-data text-[14px] text-rose">{formatNumber(x.price)} UZS</p>
                        </div>
                        <div className="flex shrink-0 items-center rounded-2xl bg-rose/[0.08]">
                          <button type="button" onClick={() => setNewQty(x.id, x.qty - 1)} className="flex h-11 w-10 items-center justify-center text-ink/70">
                            <Minus size={18} />
                          </button>
                          <span className="min-w-[2ch] text-center font-data text-[17px] font-semibold text-ink">{x.qty}</span>
                          <button
                            type="button"
                            onClick={() => setNewQty(x.id, x.qty + 1)}
                            disabled={x.stock != null && x.qty >= x.stock}
                            className="flex h-11 w-10 items-center justify-center text-rose disabled:opacity-30"
                          >
                            <Plus size={18} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className={CARD + ' space-y-1 p-4'}>
                <div className="flex justify-between px-1 py-1 text-[16px]">
                  <span className="text-warm-gray">Qaytgan mahsulot</span>
                  <span className="font-data text-ink">{formatNumber(autoRefund)} UZS</span>
                </div>
                <div className="flex justify-between px-1 py-1 text-[16px]">
                  <span className="text-warm-gray">Yangi mahsulot</span>
                  <span className="font-data text-ink">{formatNumber(Math.round(newTotal))} UZS</span>
                </div>
                <div className="flex justify-between border-t border-ink/[0.06] px-1 pt-2 text-[17px] font-semibold">
                  <span className={diff > 0 ? 'text-rose' : diff < 0 ? 'text-amber' : 'text-sage'}>
                    {diff > 0 ? "Mijoz qo'shimcha to'laydi" : diff < 0 ? 'Mijozga qaytariladi' : "Farq yo'q"}
                  </span>
                  <span className="font-data">{formatNumber(Math.abs(diff))} UZS</span>
                </div>
                {diff !== 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {Array.from(new Set(['naqd', ...paymentMethods.map((p) => p.code)])).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setDiffMethod(code)}
                        className={`h-11 rounded-full px-4 text-[15px] font-medium ${diffMethod === code ? 'bg-rose text-white' : 'bg-ink/[0.045] text-ink/80'}`}
                      >
                        {pmName(code)}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* Pul qaytarish */}
          {!isExchange && (
          <section className={CARD + ' space-y-3 p-4'}>
            <p className="px-1 text-[22px] font-bold text-ink">{t('rt_refund')}</p>
            <div className="flex h-14 items-center overflow-hidden rounded-2xl bg-ink/[0.045] focus-within:ring-2 focus-within:ring-rose/30">
              <input
                inputMode="numeric"
                value={refund ? formatNumber(Number(refund)) : ''}
                onChange={(e) => {
                  setRefundTouched(true);
                  setRefund(e.target.value.replace(/\D/g, ''));
                }}
                placeholder="0"
                className="h-full min-w-0 flex-1 bg-transparent px-5 font-data text-[18px] font-semibold text-ink outline-none"
              />
              <span className="pr-5 text-[16px] text-warm-gray">UZS</span>
            </div>
            <p className="px-1 text-[13px] leading-snug text-warm-gray">
              {Number(refund) > 0 ? 'Mijozga shu summa qaytariladi.' : "Summa yozilmasa — pul qaytarilmaydi, faqat mahsulot omborga qaytadi."}
              {autoRefund > 0 && Number(refund) !== autoRefund && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="font-semibold text-rose"
                    onClick={() => {
                      setRefundTouched(true);
                      setRefund(String(autoRefund));
                    }}
                  >
                    Hisoblangan: {formatNumber(autoRefund)} UZS — qo&apos;yish
                  </button>
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {payTypes.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setMethod(code)}
                  className={`h-11 rounded-full px-4 text-[15px] font-medium ${method === code ? 'bg-rose text-white' : 'bg-ink/[0.045] text-ink/80'}`}
                >
                  {pmName(code)}
                </button>
              ))}
            </div>
          </section>
          )}

          {/* Sabab */}
          <section className={CARD + ' space-y-3 p-4'}>
            <p className="px-1 text-[22px] font-bold text-ink">{t('reason')}</p>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setReasonKey(r);
                    if (r === 'rt_reason_defect') setIsResellable(false);
                  }}
                  className={`h-11 rounded-full px-4 text-[15px] font-medium ${reasonKey === r ? 'bg-rose text-white' : 'bg-ink/[0.045] text-ink/80'}`}
                >
                  {t(r)}
                </button>
              ))}
            </div>
            <input
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder={t('rt_comment')}
              className="h-14 w-full rounded-2xl bg-ink/[0.045] px-5 text-[16px] text-ink outline-none placeholder:text-warm-gray/80 focus:ring-2 focus:ring-rose/30"
            />
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-ink/[0.045] px-5 py-3">
              <span className="min-w-0">
                <span className="block text-[16px] text-ink">{t('rt_resellable')}</span>
                <span className="block text-[12px] text-warm-gray">{isResellable ? t('rt_resellable_on') : t('rt_resellable_off')}</span>
              </span>
              <input type="checkbox" className="sr-only" checked={isResellable} onChange={(e) => setIsResellable(e.target.checked)} />
              <span className={`inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors ${isResellable ? 'bg-rose' : 'bg-ink/[0.16]'}`}>
                <span className={`block h-[27px] w-[27px] rounded-full bg-white shadow transition-transform ${isResellable ? 'translate-x-[20px]' : ''}`} />
              </span>
            </label>
          </section>

          {submitError && <p className="mx-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 sm:mx-0">{submitError}</p>}
        </>
      )}

      {!order && !isSearching && !searchError && (
        <div className="flex flex-col items-center gap-2 px-8 py-10 text-center text-warm-gray">
          <PackageX size={40} className="opacity-40" />
          <p className="text-[15px]">{t('rt_empty_hint')}</p>
        </div>
      )}

      {order && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-30 px-4 md:bottom-6 md:left-auto md:right-6 md:w-[420px]">
          <button
            type="button"
            onClick={submit}
            disabled={isSubmitting || selected.length === 0 || order.status !== 'completed' || (isExchange && newItems.length === 0)}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white shadow-lg transition-opacity active:opacity-80 disabled:opacity-50"
          >
            {isSubmitting && <Loader2 size={18} className="animate-spin" />}
            {isExchange && selected.length > 0 && <ArrowLeftRight size={18} />}
            {selected.length === 0
              ? t('rt_pick_items')
              : isExchange
                ? newItems.length === 0
                  ? "O'rniga mahsulot tanlang"
                  : `Almashtirish${diff > 0 ? ` · +${formatNumber(diff)} UZS` : diff < 0 ? ` · −${formatNumber(-diff)} UZS` : ''}`
                : `${t('rt_submit')} · ${formatNumber(totalQty)} ${t('unit_pieces')} · ${formatNumber(Number(refund) || 0)} UZS`}
          </button>
        </div>
      )}
    </div>
  );
}
