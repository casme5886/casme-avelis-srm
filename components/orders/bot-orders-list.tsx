'use client';

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Banknote, CreditCard, MapPin, Phone, Store, Truck, X } from 'lucide-react';
import { changeShopOrderAction } from '@/lib/actions/shop-orders';
import { useToast } from '@/lib/hooks/use-toast';
import { refreshPendingBotOrders } from '@/lib/hooks/use-pending-bot-orders';
import { CANCEL_REASONS } from '@/lib/shop-orders/reasons';
import { isYandex, UZ_TAXIS, yandexGoLink, type TaxiConfig } from '@/lib/shop-orders/taxi';

type Item = { id: string; name: string; price: number; qty: number; image: string | null };
type Status = 'new' | 'accepted' | 'ready' | 'shipped' | 'done' | 'cancelled';
type Order = {
  id: string;
  number: number;
  customer_name: string | null;
  phone: string | null;
  extra_phone: string | null;
  items: Item[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  method: 'pickup' | 'delivery';
  pay_method: 'card' | 'cash' | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  taxi_url: string | null;
  taxi_service: string | null;
  distance_km: number | null;
  comment: string | null;
  status: Status;
  cancel_reason: string | null;
  handled_by: string | null;
  receipt_url: string | null;
  receipt_urls?: string[];
  created_at: string;
};
type Action = 'accept' | 'cancel' | 'ready' | 'shipped' | 'done' | 'taxi';

const fmt = (n: number) => Math.round(Number(n)).toLocaleString('ru-RU').replace(/ /g, ' ');
const LABEL: Record<Status, [string, string]> = {
  new: ['Yangi — tasdiqlash kerak', 'bg-amber/15 text-amber'],
  accepted: ["Yig'ilmoqda", 'bg-rose/10 text-rose'],
  ready: ['Tayyor — olib ketishni kutmoqda', 'bg-rose/10 text-rose'],
  shipped: ['Yetkazilmoqda', 'bg-rose/10 text-rose'],
  done: ['Topshirildi', 'bg-sage/15 text-sage'],
  cancelled: ['Bekor qilindi', 'bg-danger/10 text-danger'],
};
const STEPS_DELIVERY: [Status, string][] = [
  ['new', 'Tasdiqlash'],
  ['accepted', "Yig'ish"],
  ['shipped', 'Yetkazish'],
  ['done', 'Topshirildi'],
];
const STEPS_PICKUP: [Status, string][] = [
  ['new', 'Tasdiqlash'],
  ['accepted', "Yig'ish"],
  ['ready', 'Tayyor'],
  ['done', 'Topshirildi'],
];
const TABS = [
  ['open', 'Faol'],
  ['done', 'Topshirilgan'],
  ['cancelled', 'Bekor'],
] as const;

function Steps({ o }: { o: Order }) {
  if (o.status === 'cancelled') return null;
  const steps = o.method === 'delivery' ? STEPS_DELIVERY : STEPS_PICKUP;
  const at = steps.findIndex(([k]) => k === o.status);
  return (
    <div className="flex items-center gap-1">
      {steps.map(([k, l], i) => (
        <div key={k} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <span className={`h-1.5 w-full rounded-full ${i <= at ? 'bg-rose' : 'bg-ink/10'}`} />
          <span className={`truncate text-[11px] ${i === at ? 'font-semibold text-rose' : 'text-warm-gray'}`}>{l}</span>
        </div>
      ))}
    </div>
  );
}

/** Yetkazishga berish: to'lov turiga qarab taksi (karta — Yandex Go, naqd — Millennium), havola va narx. */
function DispatchSheet({
  o,
  update,
  taxi,
  storeGeo,
  onClose,
  onSave,
}: {
  o: Order;
  update: boolean;
  taxi: TaxiConfig;
  storeGeo: { lat: number; lng: number } | null;
  onClose: () => void;
  onSave: (url: string, fee: number | null, service: string) => void;
}) {
  const pay = o.pay_method === 'cash' ? 'cash' : 'card';
  // To'lov turiga mos taksilar birinchi ("Tavsiya"), keyin qolganlari
  const rec = taxi[pay];
  const rest = taxi[pay === 'cash' ? 'card' : 'cash'].filter((t) => !rec.includes(t));
  const options = [...rec, ...rest];
  const [svcName, setSvcName] = useState<string>(() => o.taxi_service ?? rec[0] ?? rest[0] ?? '');
  const [isOther, setIsOther] = useState(() => !!o.taxi_service && !options.includes(o.taxi_service));
  const [other, setOther] = useState(isOther ? (o.taxi_service ?? '') : '');
  const [url, setUrl] = useState(o.taxi_url ?? '');
  const [fee, setFee] = useState(o.delivery_fee ? String(Math.round(o.delivery_fee)) : '');
  const [copied, setCopied] = useState(false);
  const svc = { name: isOther || !options.length ? other : svcName };
  const to = o.lat != null && o.lng != null ? { lat: Number(o.lat), lng: Number(o.lng) } : null;
  const total = Number(o.subtotal) + (Number(fee) || 0);
  const ticket = [
    `Buyurtma #${o.number}`,
    `Mijoz: ${o.customer_name ?? ''} ${o.phone ?? ''}`.trim(),
    to ? `Manzil: https://yandex.uz/maps/?pt=${to.lng},${to.lat}&z=17&l=map` : '',
    o.address ? `Qo'shimcha: ${o.address}` : '',
    pay === 'cash' ? `Mijozdan naqd olinsin: ${fmt(total)} so'm` : "To'langan (karta)",
  ]
    .filter(Boolean)
    .join('\n');

  const chip = (key: string, label: string, active: boolean, onClick: () => void, hint?: string) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      className={`flex flex-col items-start rounded-2xl border-2 px-3 py-2 text-left ${active ? 'border-rose bg-rose/[0.05]' : 'border-transparent bg-ink/[0.04]'}`}
    >
      <span className="text-[14px] font-semibold text-ink">{label}</span>
      {hint && <span className="text-[11px] text-warm-gray">{hint}</span>}
    </button>
  );

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-[28px] bg-surface p-5 sm:rounded-[28px]"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[20px] font-bold text-ink">
          {update ? 'Taksi' : 'Yetkazishga berish'} · #{o.number}
        </p>
        <p className={`rounded-2xl px-4 py-2.5 text-[14px] font-semibold ${pay === 'cash' ? 'bg-amber/[0.12] text-ink' : 'bg-rose/[0.08] text-rose'}`}>
          {pay === 'cash' ? `💵 Naqd — kuryer mijozdan ${fmt(total)} so'm oladi` : "💳 Karta orqali to'langan"}
        </p>

        <div className="flex flex-wrap gap-2">
          {options.map((t) =>
            chip(t, t, !isOther && svcName === t, () => {
              setIsOther(false);
              setSvcName(t);
            }, rec.includes(t) ? 'Tavsiya' : undefined)
          )}
          {chip('__other', 'Boshqa', isOther || !options.length, () => setIsOther(true))}
        </div>
        {(isOther || !options.length) && (
          <input
            value={other}
            list="uz-taxis"
            onChange={(e) => setOther(e.target.value.slice(0, 40))}
            placeholder="Taksi nomi"
            className="h-12 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/30"
          />
        )}

        <datalist id="uz-taxis">
          {UZ_TAXIS.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>

        <div className="grid grid-cols-2 gap-2">
          {isYandex(svc.name) && to && (
            <a
              href={yandexGoLink(storeGeo, to)}
              target="_blank"
              rel="noreferrer"
              className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#FCE000] text-[15px] font-semibold text-black"
            >
              🚕 {svc.name}da manzil bilan ochish
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(ticket);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="col-span-2 flex h-12 items-center justify-center rounded-2xl bg-ink/[0.06] text-[14px] font-semibold text-ink"
          >
            {copied ? 'Nusxalandi ✓' : "📋 Ma'lumotni nusxalash"}
          </button>
        </div>
        <p className="text-[12px] leading-snug text-warm-gray">
          Nusxada: mijoz, telefon, xarita havolasi{pay === 'cash' ? ' va olinadigan naqd summa' : ''} — taksi operatori yoki haydovchiga yuborish uchun.
        </p>

        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Taksini kuzatish havolasi (ixtiyoriy)"
          inputMode="url"
          className="h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30"
        />
        <div>
          <p className="mb-1.5 px-1 text-[13px] font-semibold text-warm-gray">Yetkazish narxi (so&apos;m)</p>
          <input
            value={fee}
            onChange={(e) => setFee(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric"
            placeholder="0"
            className="h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30"
          />
          <p className="mt-1.5 px-1 text-[13px] text-warm-gray">
            Mijoz to&apos;laydi: {fmt(total)} so&apos;m{pay === 'cash' ? ' (naqd, kuryerga)' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSave(url, fee === '' ? null : Number(fee), svc.name.trim())}
          className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white"
        >
          {update ? 'Saqlash va mijozga yuborish' : '🚚 Yetkazishga berish va mijozga xabar'}
        </button>
      </div>
    </div>,
    document.body
  );
}

export function BotOrdersList({
  orders,
  taxi,
  storeGeo,
}: {
  orders: Order[];
  taxi: TaxiConfig;
  storeGeo: { lat: number; lng: number } | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [dispatch, setDispatch] = useState<{ o: Order; update: boolean } | null>(null);
  const [cancelFor, setCancelFor] = useState<Order | null>(null);
  const [customReason, setCustomReason] = useState('');

  const isOpen = (o: Order) => !['done', 'cancelled'].includes(o.status);
  const list = useMemo(() => orders.filter((o) => (tab === 'open' ? !['done', 'cancelled'].includes(o.status) : o.status === tab)), [orders, tab]);
  const count = (k: string) => orders.filter((o) => (k === 'open' ? isOpen(o) : o.status === k)).length;

  async function act(o: Order, action: Action, opts: { reason?: string; taxiUrl?: string; fee?: number | null; taxiService?: string } = {}) {
    if (action === 'cancel' && opts.reason === undefined) {
      setCancelFor(o);
      return;
    }
    setBusy(o.id);
    const r = await changeShopOrderAction(o.id, action, opts).catch((e: Error) => ({ error: e.message }));
    setBusy(null);
    if ('error' in r && r.error) return showToast(r.error, 'error');
    showToast(action === 'accept' ? "Tasdiqlandi — sotuv tranzaksiyalarga qo'shildi" : 'Saqlandi', 'success');
    refreshPendingBotOrders();
    router.refresh();
  }

  const btn = 'h-11 rounded-xl px-4 text-[14px] font-semibold';
  return (
    <div className="space-y-3 pb-6">
      <div data-own-header className="space-y-3 rounded-b-3xl bg-surface px-4 pb-3 pt-3 shadow-sm sm:rounded-3xl">
        <p className="text-[22px] font-bold text-ink">Telegram buyurtmalar</p>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-ink/[0.06] p-1">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`h-10 rounded-xl text-[14px] font-semibold ${tab === k ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
            >
              {l} <span className="text-[12px] opacity-70">{count(k)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 px-3 sm:px-0 lg:grid-cols-2">
        {list.length === 0 && <p className="rounded-3xl bg-surface p-8 text-center text-[15px] text-warm-gray lg:col-span-2">Buyurtma yo&apos;q</p>}
        {list.map((o) => {
          const [lbl, cls] = LABEL[o.status];
          const digits = (o.phone ?? '').replace(/\D/g, '');
          const pay = o.pay_method ?? 'card';
          const hasGeo = o.lat != null && o.lng != null;
          return (
            <div key={o.id} className={`space-y-3 rounded-3xl bg-surface p-4 ${busy === o.id ? 'pointer-events-none opacity-60' : ''}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[18px] font-bold text-ink">
                    #{o.number} · {o.customer_name || 'Mijoz'}
                  </p>
                  <p className="text-[13px] text-warm-gray">
                    {new Date(o.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    {o.handled_by ? ` · ${o.handled_by}` : ''}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${cls}`}>{lbl}</span>
              </div>

              <Steps o={o} />

              <div className="flex flex-wrap gap-2 text-[14px]">
                {digits && (
                  <a href={`tel:+${digits}`} className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 font-data text-rose">
                    <Phone size={15} /> {o.phone}
                  </a>
                )}
                {o.extra_phone && (
                  <a href={`tel:${o.extra_phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 font-data text-rose">
                    <Phone size={15} /> {o.extra_phone}
                  </a>
                )}
                <span className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 text-ink">
                  {pay === 'cash' ? <Banknote size={15} /> : <CreditCard size={15} />}
                  {pay === 'cash' ? 'Naqd' : 'Karta (chek)'}
                </span>
                <span className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 text-ink">
                  {o.method === 'delivery' ? <Truck size={15} /> : <Store size={15} />}
                  {o.method === 'delivery' ? `Yetkazib berish${o.distance_km != null ? ` · ~${Number(o.distance_km)} km` : ''}` : 'Olib ketadi'}
                </span>
              </div>

              {o.method === 'delivery' && (
                <div className="space-y-2 rounded-2xl bg-ink/[0.03] p-3">
                  {hasGeo && (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`https://yandex.uz/maps/?pt=${o.lng},${o.lat}&z=17&l=map`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 rounded-xl bg-surface px-3 py-2 text-[14px] font-semibold text-rose"
                      >
                        <MapPin size={15} /> Yandex xarita
                      </a>
                      <a
                        href={`https://www.google.com/maps?q=${o.lat},${o.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 rounded-xl bg-surface px-3 py-2 text-[14px] font-semibold text-rose"
                      >
                        <MapPin size={15} /> Google xarita
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(`${o.lat},${o.lng}`);
                          showToast("Koordinata nusxalandi — taksi ilovasiga qo'ying", 'success');
                        }}
                        className="rounded-xl bg-surface px-3 py-2 text-[14px] font-semibold text-ink"
                      >
                        Koordinatani nusxalash
                      </button>
                    </div>
                  )}
                  {o.address && <p className="text-[14px] text-ink">🏠 {o.address}</p>}
                  {o.taxi_service && <p className="text-[14px] font-semibold text-ink">🚕 {o.taxi_service}</p>}
                  {o.taxi_url && (
                    <a href={o.taxi_url} target="_blank" rel="noreferrer" className="block truncate text-[14px] font-semibold text-rose">
                      {o.taxi_url}
                    </a>
                  )}
                </div>
              )}

              <div className="space-y-1 rounded-2xl bg-ink/[0.03] p-3">
                {o.items.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 py-1 text-[14px]">
                    <button
                      type="button"
                      onClick={() => i.image && setPhoto(i.image)}
                      className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface text-warm-gray ring-1 ring-ink/[0.06]"
                      aria-label={i.name}
                    >
                      {i.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Store size={18} />
                      )}
                    </button>
                    <span className="min-w-0 flex-1 text-ink">
                      <span className="line-clamp-2">{i.name}</span>
                      <span className="text-warm-gray">{fmt(i.price)} × {i.qty}</span>
                    </span>
                    <span className="shrink-0 font-data font-semibold text-ink">{fmt(i.price * i.qty)}</span>
                  </div>
                ))}
                {(o.method === 'delivery' || o.delivery_fee > 0) && (
                  <div className="flex gap-2 text-[14px] text-warm-gray">
                    <span className="flex-1">Yetkazish</span>
                    <span className="font-data">{o.delivery_fee > 0 ? fmt(o.delivery_fee) : '—'}</span>
                  </div>
                )}
                <div className="flex gap-2 border-t border-ink/[0.06] pt-1.5 text-[15px] font-bold text-ink">
                  <span className="flex-1">{pay === 'cash' ? 'Naqd olinadi' : "Kartaga o'tkazildi"}</span>
                  <span className="font-data">{fmt(o.total)} so&apos;m</span>
                </div>
              </div>
              {o.comment && <p className="text-[14px] text-warm-gray">💬 {o.comment}</p>}
              {o.status === 'cancelled' && o.cancel_reason && <p className="text-[14px] text-danger">Sabab: {o.cancel_reason}</p>}

              <div className="flex flex-wrap gap-2">
                {(o.receipt_urls?.length ? o.receipt_urls : o.receipt_url ? [o.receipt_url] : []).map((u, i, arr) => (
                  <button key={u} type="button" onClick={() => setPhoto(u)} className={`${btn} bg-ink/[0.06] text-ink`}>
                    🧾 {arr.length > 1 ? `Chek ${i + 1}` : "Chekni ko'rish"}
                  </button>
                ))}
                {o.status === 'new' && (
                  <button type="button" onClick={() => act(o, 'accept')} className={`${btn} flex-1 bg-rose text-white`}>
                    ✅ Tasdiqlash
                  </button>
                )}
                {o.status === 'accepted' && o.method === 'delivery' && (
                  <button type="button" onClick={() => setDispatch({ o, update: false })} className={`${btn} flex-1 bg-rose text-white`}>
                    🚚 Yetkazishga berish
                  </button>
                )}
                {o.status === 'accepted' && o.method === 'pickup' && (
                  <button type="button" onClick={() => act(o, 'ready')} className={`${btn} flex-1 bg-rose text-white`}>
                    📦 Tayyor
                  </button>
                )}
                {o.status === 'shipped' && (
                  <>
                    <button type="button" onClick={() => setDispatch({ o, update: true })} className={`${btn} bg-ink/[0.06] text-ink`}>
                      🚕 Taksi havolasi
                    </button>
                    <button type="button" onClick={() => act(o, 'done')} className={`${btn} flex-1 bg-rose text-white`}>
                      ✅ Mijozga yetkazildi
                    </button>
                  </>
                )}
                {o.status === 'ready' && (
                  <button type="button" onClick={() => act(o, 'done')} className={`${btn} flex-1 bg-rose text-white`}>
                    ✅ Topshirildi
                  </button>
                )}
                {o.status === 'new' && (
                  <button type="button" onClick={() => act(o, 'cancel')} className={`${btn} bg-danger/10 text-danger`}>
                    Bekor qilish
                  </button>
                )}
              </div>
              {o.status !== 'new' && isOpen(o) && (
                <p className="text-[12px] leading-snug text-warm-gray">
                  Sotuv tranzaksiyalarga yozilgan. Mijoz rad etsa — Tranzaksiyalar bo&apos;limidan shu sotuvga «Qaytarish» qiling.
                </p>
              )}
              <div className="hidden">
              </div>
            </div>
          );
        })}
      </div>

      {dispatch && (
        <DispatchSheet
          o={dispatch.o}
          update={dispatch.update}
          taxi={taxi}
          storeGeo={storeGeo}
          onClose={() => setDispatch(null)}
          onSave={(url, fee, service) => {
            const { o, update } = dispatch;
            setDispatch(null);
            void act(o, update ? 'taxi' : 'shipped', { taxiUrl: url, fee, taxiService: service });
          }}
        />
      )}

      {cancelFor &&
        createPortal(
          <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setCancelFor(null)}>
            <div
              className="w-full max-w-md space-y-2 rounded-t-[28px] bg-surface p-5 sm:rounded-[28px]"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-[20px] font-bold text-ink">Bekor qilish · #{cancelFor.number}</p>
              <p className="pb-1 text-[14px] text-warm-gray">Sababni tanlang — u mijozga botda «Sabab: …» bo&apos;lib boradi.</p>
              {CANCEL_REASONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    const o = cancelFor;
                    setCancelFor(null);
                    void act(o, 'cancel', { reason: t });
                  }}
                  className="flex h-12 w-full items-center rounded-2xl bg-ink/[0.04] px-4 text-left text-[15px] font-medium text-ink active:bg-ink/[0.08]"
                >
                  {t}
                </button>
              ))}
              <div className="flex gap-2 pt-1">
                <input
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value.slice(0, 200))}
                  placeholder="Boshqa sabab…"
                  className="h-12 min-w-0 flex-1 rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/30"
                />
                <button
                  type="button"
                  onClick={() => {
                    const o = cancelFor;
                    setCancelFor(null);
                    void act(o, 'cancel', { reason: customReason.trim() });
                    setCustomReason('');
                  }}
                  className="h-12 shrink-0 rounded-2xl bg-danger px-4 text-[15px] font-semibold text-white"
                >
                  Bekor qilish
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {photo && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={() => setPhoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Chek" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
          <button type="button" aria-label="Yopish" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white">
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
}
