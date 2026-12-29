'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, ChevronDown, ChevronLeft, Download, Eye, EyeOff, ImageOff, MoreHorizontal, Pencil, Plus, Printer, Share2, Tag, Trash2, Undo2, X } from 'lucide-react';
import { usePerms } from '@/lib/auth/perms-context';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { voidSaleAction } from '@/lib/actions/orders';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';
import { editSaleAction } from '@/lib/actions/orders';
import { useToast } from '@/lib/hooks/use-toast';

const card = 'overflow-hidden rounded-[28px] bg-surface';
const money = (n: number) => formatNumber(Math.round(n));
const PROFIT_KEY = 'merko:sale:show-profit';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className={card}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between border-b border-ink/[0.06] px-5 py-5 text-left">
        <h2 className="text-[24px] font-bold text-ink">{title}</h2>
        <ChevronDown size={26} className={`text-warm-gray transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && children}
    </section>
  );
}

function Row({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-ink/[0.06] px-5 py-4 last:border-b-0">
      <span className={`text-[17px] ${accent ? 'font-semibold text-rose' : 'text-warm-gray'}`}>{label}</span>
      <span className={`text-right text-[17px] ${accent ? 'font-semibold text-rose' : 'text-ink/85'}`}>{value}</span>
    </div>
  );
}

export type SaleEdit = {
  id: string;
  editor: string;
  at: string;
  changes: {
    comment?: { old: string | null; new: string | null };
    payments?: { old: { type: string; amount: number }[]; new: { type: string; amount: number }[] };
  };
};

/** Tahrirlash tarixi: kim, qachon, nimani o'zgartirdi. */
export function SaleEditHistory({ edits, pmName }: { edits: SaleEdit[]; pmName: (c: string) => string }) {
  const { t } = useTranslation();
  const payStr = (arr: { type: string; amount: number }[]) =>
    arr.length ? arr.map((p) => `${pmName(p.type)} ${money(Number(p.amount))}`).join(', ') : '—';
  return (
    <div>
      {edits.map((e) => {
        const d = new Date(e.at);
        return (
          <div key={e.id} className="border-b border-ink/[0.06] px-5 py-4 last:border-b-0">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[16px] font-semibold text-ink">{e.editor}</span>
              <span className="font-data text-[13px] text-warm-gray">
                {d.toLocaleDateString('ru-RU')} {d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            {e.changes.payments && (
              <p className="mt-1 text-[14px] text-ink/75">
                {t('sd_payment')}: <span className="text-warm-gray line-through">{payStr(e.changes.payments.old)}</span> →{' '}
                <span className="font-medium">{payStr(e.changes.payments.new)}</span>
              </p>
            )}
            {e.changes.comment && (
              <p className="mt-1 text-[14px] text-ink/75">
                {t('pd_description')}: <span className="text-warm-gray line-through">{e.changes.comment.old || '—'}</span> →{' '}
                <span className="font-medium">{e.changes.comment.new || '—'}</span>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SaleDetailMobile({
  order,
  saleEdits = [],
  coverImages,
  paymentMethods,
  canEdit,
  canReturn,
  onPrint,
}: {
  order: any;
  saleEdits?: SaleEdit[];
  coverImages: Record<string, { url: string; altText: string | null }>;
  paymentMethods: { code: string; display_name: string }[];
  canEdit: boolean;
  canReturn: boolean;
  onPrint: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const { isOwner, canSeeCost: canSeeCostPerm } = usePerms();
  // Tannarx/foydani bitta tugma bilan yashirish (mijoz yonida) — tanlov eslab qolinadi
  const [showProfit, setShowProfit] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(PROFIT_KEY) === '0') setShowProfit(false);
    } catch {}
  }, []);
  const toggleProfit = () =>
    setShowProfit((v) => {
      try {
        localStorage.setItem(PROFIT_KEY, v ? '0' : '1');
      } catch {}
      return !v;
    });
  const canSeeCost = canSeeCostPerm && showProfit;
  const [voidErr, setVoidErr] = useState<string | null>(null);

  async function voidSale() {
    if (!(await confirmDialog(t('sd_void_confirm').replace('{n}', String(order.order_number))))) return;
    setVoidErr(null);
    const res = await voidSaleAction(order.id);
    if ('error' in res) {
      setVoidErr(res.error);
      return;
    }
    if (window.history.length > 1) {
      router.back();
      setTimeout(() => router.refresh(), 150);
    } else {
      router.replace('/transactions');
    }
  }
  const pmName = (code: string) => paymentMethods.find((p) => p.code === code)?.display_name ?? (code === 'almashtirish' ? 'Almashtirish' : code);
  const total = Number(order.total_amount);
  const payments = (order.payments ?? []) as { id: string; payment_type: string; amount: number }[];
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const created = new Date(order.created_at);
  const dateStr = `${created.toLocaleDateString('ru-RU')} | ${created.toLocaleTimeString('ru-RU')}`;
  const storeName = order.warehouses?.name ?? '—';
  // Tannarx (faqat ruxsati borlarga): sotilgandagi partiya tannarxi × miqdor
  const costItems = ((order.order_items ?? []) as any[]).filter((x) => x.cost_price != null);
  const costTotal = costItems.reduce((a, x) => a + Number(x.cost_price) * Number(x.quantity), 0);
  const hasCost = canSeeCost && costItems.length > 0;
  const profit = total - costTotal;
  const margin = total > 0 ? Math.round((profit / total) * 1000) / 10 : 0;
  const seller = order.cashier?.full_name ?? '—';

  async function share() {
    const lines = [
      `${t('sale_word')} #${order.order_number}`,
      dateStr,
      '',
      ...(order.order_items ?? []).map(
        (it: any) => `${it.products?.name_i18n?.uz ?? ''} — ${it.quantity} × ${money(Number(it.price))}`
      ),
      '',
      `${t('total')}: ${money(total)} UZS`,
      ...payments.map((p) => `${pmName(p.payment_type)}: ${money(Number(p.amount))} UZS`),
    ];
    const text = lines.join('\n');
    try {
      if (navigator.share) await navigator.share({ title: `#${order.order_number}`, text });
      else await navigator.clipboard.writeText(text);
    } catch {
      /* bekor qilindi */
    }
  }

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-28 md:hidden">
      <div data-own-header className="rounded-b-[24px] bg-surface px-2 pb-2" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}>
        <div className="relative flex min-h-14 items-center justify-center">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push('/transactions'))}
            aria-label={t('back')}
            className="absolute left-0 flex h-12 w-12 items-center justify-center text-rose"
          >
            <ChevronLeft size={32} />
          </button>
          <div className="text-center">
            <p className="text-[18px] font-semibold text-ink">
              {t('sale_word')} #{order.order_number}
            </p>
            <p className="font-data text-[15px] font-semibold text-rose">{money(total)} UZS</p>
          </div>
          {canSeeCostPerm && (
            <button
              type="button"
              onClick={toggleProfit}
              aria-pressed={showProfit}
              aria-label={showProfit ? 'Foydani yashirish' : "Foydani ko'rsatish"}
              title={showProfit ? 'Foydani yashirish' : "Foydani ko'rsatish"}
              className="absolute right-12 flex h-12 w-12 items-center justify-center text-rose"
            >
              {showProfit ? <Eye size={24} /> : <EyeOff size={24} />}
            </button>
          )}
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="..." className="absolute right-1 flex h-12 w-12 items-center justify-center text-rose">
            <MoreHorizontal size={28} />
          </button>
        </div>
      </div>

      <Section title={t('sd_payment')}>
        {payments.length === 0 && <Row label={t('no_payment')} value="—" />}
        {payments.map((p) => (
          <Row key={p.id} label={pmName(p.payment_type)} value={<span className="font-data">{money(Number(p.amount))} <span className="text-warm-gray">UZS</span></span>} />
        ))}
        {Number(order.debt_amount) > 0 && (
          <Row label={t('sd_debt')} value={<span className="font-data text-amber">{money(Number(order.debt_amount))} UZS</span>} />
        )}
        <Row accent label={t('total')} value={`${money(total)} UZS`} />
        {hasCost && (
          <>
            <Row label="Tannarx" value={<span className="font-data">{money(costTotal)} <span className="text-warm-gray">UZS</span></span>} />
            <Row
              label="Foyda"
              value={
                <span className={`font-data font-semibold ${profit >= 0 ? 'text-sage' : 'text-danger'}`}>
                  {money(profit)} UZS <span className="text-[13px] font-normal text-warm-gray">· {margin}%</span>
                </span>
              }
            />
          </>
        )}
      </Section>

      <Section title={t('sd_cart')}>
        {(order.order_items ?? []).map((it: any) => {
          const cover = coverImages[it.product_id];
          // Har bir mahsulot uchun haqiqatda olingan narx (chekdagi umumiy chegirma taqsimlangan) va chegirma foizi
          const items = (order.order_items ?? []) as any[];
          const lineSum = (x: any) => Number(x.subtotal ?? Number(x.price) * Number(x.quantity));
          const sumAll = items.reduce((a, x) => a + lineSum(x), 0);
          const k = sumAll > 0 ? total / sumAll : 1;
          const eff = Math.round((lineSum(it) / Math.max(1, Number(it.quantity))) * k * 100) / 100;
          const base = Math.max(Number(it.list_price ?? 0), Number(it.price));
          const disc = base - eff > 0.009;
          const pct = base > 0 ? Math.round((1 - eff / base) * 10000) / 100 : 0;
          const meta = [it.products?.sku, it.products?.barcode].filter(Boolean).join(' / ');
          return (
            <Link key={it.id} href={`/products/${it.product_id}`} className="flex items-center gap-3 border-b border-ink/[0.06] px-4 py-4 last:border-b-0">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-ink/10 bg-white">
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cover.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-warm-gray">
                    <ImageOff size={18} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-3 text-[16px] font-semibold leading-snug text-ink">{it.products?.name_i18n?.uz}</p>
                <p className="flex flex-wrap items-baseline gap-x-2 font-data text-[15px] font-semibold">
                  <span className={disc ? 'text-danger' : 'text-rose'}>{money(eff)} UZS</span>
                  {disc && <span className="text-[13px] font-normal text-warm-gray line-through">{money(base)} UZS</span>}
                </p>
                {disc && (
                  <p className="flex items-center gap-1 text-[13px] font-medium text-danger">
                    <Tag size={13} />
                    {t('pos_line_discount_pct').replace('{p}', String(pct))}
                  </p>
                )}
                {canSeeCost && it.cost_price != null && (
                  <p className="font-data text-[13px] text-warm-gray">
                    Tannarx: {money(Number(it.cost_price))} UZS
                    {eff > 0 && (
                      <span className={eff - Number(it.cost_price) >= 0 ? 'text-sage' : 'text-danger'}>
                        {' '}
                        · foyda {money(Math.round((eff - Number(it.cost_price)) * 100) / 100)}
                      </span>
                    )}
                  </p>
                )}
                {meta && <p className="truncate font-data text-[13px] text-warm-gray">{meta}</p>}
              </div>
              <div className="flex h-16 min-w-[76px] shrink-0 items-center justify-center rounded-2xl border-2 border-dashed border-ink/15 px-2 font-data text-[17px] text-ink/80">
                {Number(it.quantity)} <span className="ml-1 text-warm-gray">{t('unit_pieces')}</span>
              </div>
            </Link>
          );
        })}
      </Section>

      <Section title={t('sd_details')}>
        <Row label={t('sd_datetime')} value={<span className="font-data">{dateStr}</span>} />
        <Row label={t('pd_store')} value={storeName} />
        <Row
          label={t('customer_col')}
          value={
            order.customer_id && order.customers ? (
              <Link href={`/customers/${order.customer_id}`} className="inline-flex items-center gap-1 font-medium text-rose">
                {order.customers.full_name || order.customers.phone || '—'}
                <ChevronRight size={18} />
              </Link>
            ) : (
              '—'
            )
          }
        />
        <Row label={t('sd_seller')} value={seller} />
        <Row label={t('pd_description')} value={order.comment || '—'} />
      </Section>

      {saleEdits.length > 0 && (
        <Section title={t('sd_edit_history')}>
          <SaleEditHistory edits={saleEdits} pmName={pmName} />
        </Section>
      )}

      {canEdit && paid >= 0 && (
        <div className="fixed inset-x-0 z-30 px-3" style={{ bottom: 'calc(5.25rem + max(env(safe-area-inset-bottom), 30px))' }}>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,0.12)] active:scale-[0.98]"
          >
            {t('pd_edit')}
          </button>
        </div>
      )}

      {voidErr && (
        <p className="mx-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{voidErr}</p>
      )}

      {menuOpen && (
        <ActionSheet onClose={() => setMenuOpen(false)} title={t('sd_choose_action')}>
          {canEdit && (
            <SheetItem icon={<Pencil size={20} />} label={t('pd_edit')} onClick={() => { setMenuOpen(false); setEditOpen(true); }} />
          )}
          <SheetItem icon={<Printer size={20} />} label={t('sd_print_receipt')} onClick={() => { setMenuOpen(false); onPrint(); }} />
          <SheetItem icon={<Download size={20} />} label={t('sd_download_receipt')} onClick={() => { setMenuOpen(false); onPrint(); }} />
          <SheetItem icon={<Share2 size={20} />} label={t('sd_share_receipt')} onClick={() => { setMenuOpen(false); void share(); }} />
          {canReturn && order.status === 'completed' && (
            <SheetItem
              icon={<ArrowLeftRight size={20} />}
              label="Almashtirish"
              onClick={() => { setMenuOpen(false); router.push(`/returns/new?order=${encodeURIComponent(order.order_number)}&mode=exchange`); }}
            />
          )}
          {canReturn && (
            <SheetItem
              icon={<Undo2 size={20} />}
              label={t('sd_return')}
              danger
              onClick={() => { setMenuOpen(false); router.push(`/returns/new?order=${encodeURIComponent(order.order_number)}`); }}
            />
          )}
          {isOwner && order.status === 'completed' && (
            <SheetItem icon={<Trash2 size={20} />} label={t('sd_void')} danger onClick={() => { setMenuOpen(false); void voidSale(); }} />
          )}
        </ActionSheet>
      )}

      {editOpen && (
        <EditSaleSheet
          order={order}
          payments={payments}
          paymentMethods={paymentMethods}
          onClose={() => setEditOpen(false)}
          onSaved={() => { setEditOpen(false); router.refresh(); }}
        />
      )}
    </div>
  );
}

function ActionSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useTranslation();
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end bg-black/40" onClick={onClose}>
      <div
        className="w-full space-y-3 rounded-t-[36px] bg-surface px-4 pt-7"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.5rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="pb-2 text-center text-[22px] font-bold text-ink">{title}</p>
        {children}
        <button type="button" onClick={onClose} className="mt-3 h-16 w-full rounded-2xl bg-ink/[0.05] text-[17px] font-semibold text-ink/80">
          {t('close')}
        </button>
      </div>
    </div>,
    document.body
  );
}

function SheetItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-16 w-full items-center gap-4 rounded-2xl bg-ink/[0.05] px-6 text-[17px] font-semibold ${danger ? 'text-red-600' : 'text-ink/80'}`}
    >
      <span className={danger ? 'text-red-600' : 'text-rose'}>{icon}</span>
      {label}
    </button>
  );
}

export function EditSaleSheet({
  order,
  payments,
  paymentMethods,
  onClose,
  onSaved,
}: {
  order: any;
  payments: { payment_type: string; amount: number }[];
  paymentMethods: { code: string; display_name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'details' | 'payment'>('details');
  const [comment, setComment] = useState<string>(order.comment ?? '');
  const [rows, setRows] = useState(payments.map((p) => ({ type: p.payment_type, amount: String(Math.round(Number(p.amount))) })));
  const [saving, setSaving] = useState(false);
  const paidTotal = useMemo(() => payments.reduce((s, p) => s + Number(p.amount), 0), [payments]);
  const entered = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const left = Math.round(paidTotal - entered);
  const pmName = (code: string) => paymentMethods.find((p) => p.code === code)?.display_name ?? code;
  const paymentsChanged =
    JSON.stringify(rows.map((r) => [r.type, Number(r.amount)])) !==
    JSON.stringify(payments.map((p) => [p.payment_type, Math.round(Number(p.amount))]));

  async function save() {
    if (paymentsChanged && left !== 0) {
      showToast(t('sd_payments_must_match'), 'error');
      setTab('payment');
      return;
    }
    setSaving(true);
    const res = await editSaleAction({
      orderId: order.id,
      comment,
      payments: paymentsChanged ? rows.map((r) => ({ type: r.type, amount: Number(r.amount) || 0 })) : null,
    });
    setSaving(false);
    if ('error' in res) {
      showToast(res.error, 'error');
      return;
    }
    showToast(t('saved'), 'success');
    onSaved();
  }

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col bg-porcelain">
      <div className="flex items-center justify-between rounded-b-[24px] bg-surface px-5 pb-4" style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}>
        <button type="button" onClick={onClose} className="text-[17px] text-ink/70">{t('cancel')}</button>
        <p className="text-[18px] font-semibold text-ink">{t('pd_edit')}</p>
        <button type="button" onClick={save} disabled={saving} className="text-[17px] font-semibold text-rose disabled:opacity-50">
          {t('save')}
        </button>
      </div>

      <div className="mx-0 mt-3 flex gap-2 rounded-[24px] bg-surface p-3">
        {(['details', 'payment'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`h-12 flex-1 rounded-full border text-[16px] ${tab === k ? 'border-ink/10 bg-ink/[0.05] font-semibold text-rose' : 'border-ink/10 text-ink/70'}`}
          >
            {k === 'details' ? t('sd_details') : t('sd_payment')}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto pt-3">
        {tab === 'details' ? (
          <section className={card}>
            <p className="border-b border-ink/[0.06] px-5 py-5 text-[22px] font-bold text-ink">{t('sd_other_details')}</p>
            <div className="p-4">
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t('pd_description')}
                rows={3}
                className="w-full rounded-2xl bg-ink/[0.05] px-4 py-4 text-[17px] text-ink outline-none placeholder:text-warm-gray"
              />
            </div>
          </section>
        ) : (
          <>
            <section className={card}>
              <Row label={t('total')} value={<span className="font-data text-[26px] font-bold text-ink">{money(paidTotal)} <span className="text-[15px] text-warm-gray">UZS</span></span>} />
              <div className="flex items-center justify-between px-5 py-4">
                <span className={`text-[17px] font-semibold ${left === 0 ? 'text-sage' : 'text-amber'}`}>{t('sd_to_pay')}</span>
                <span className={`font-data text-[26px] font-bold ${left === 0 ? 'text-sage' : 'text-amber'}`}>
                  {money(left)} <span className="text-[15px]">UZS</span>
                </span>
              </div>
            </section>
            <section className={card}>
              <p className="px-5 pt-5 text-[20px] font-bold text-ink">{t('sd_choose_method')}</p>
              <div className="flex gap-2 overflow-x-auto px-5 py-4">
                {paymentMethods.map((m) => (
                  <button
                    key={m.code}
                    type="button"
                    onClick={() =>
                      setRows((rs) =>
                        rs.some((r) => r.type === m.code)
                          ? rs
                          : [...rs, { type: m.code, amount: String(Math.max(left, 0)) }]
                      )
                    }
                    className="flex h-12 shrink-0 items-center gap-1.5 rounded-full border border-ink/10 px-4 text-[15px] text-ink/80"
                  >
                    <Plus size={16} /> {m.display_name}
                  </button>
                ))}
              </div>
              <div className="space-y-2 px-4 pb-5">
                {rows.map((r, i) => (
                  <div key={r.type} className="flex h-16 items-center rounded-2xl bg-ink/[0.05]">
                    <span className="w-[42%] truncate border-r border-ink/10 px-4 text-[16px] text-ink/80">{pmName(r.type)}</span>
                    <input
                      inputMode="numeric"
                      value={r.amount}
                      onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, amount: e.target.value.replace(/[^\d]/g, '') } : x)))}
                      className="min-w-0 flex-1 bg-transparent px-3 text-right font-data text-[17px] text-ink outline-none"
                    />
                    <span className="pr-2 text-[14px] text-warm-gray">UZS</span>
                    <button
                      type="button"
                      onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                      className="mr-3 flex h-7 w-7 items-center justify-center rounded-full bg-red-500 text-white"
                      aria-label={t('delete')}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
