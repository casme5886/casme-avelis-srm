'use client';

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banknote, ChevronLeft, ChevronRight, CreditCard, MapPin, Phone, Store, Truck, X, Package as PackageIcon } from 'lucide-react';
import { changeShopOrderAction } from '@/lib/actions/shop-orders';
import { useToast } from '@/lib/hooks/use-toast';
import { refreshPendingBotOrders } from '@/lib/hooks/use-pending-bot-orders';
import { CANCEL_REASONS } from '@/lib/shop-orders/reasons';
import { isYandex, UZ_TAXIS, yandexGoLink, type TaxiConfig, taxiAppLink } from '@/lib/shop-orders/taxi';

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
  taxi_fee?: number | null;
  total: number;
  method: 'pickup' | 'delivery' | 'post';
  pay_method: 'card' | 'cash' | null;
  address: string | null;
  region?: string | null;
  district?: string | null;
  post_track?: string | null;
  post_door?: boolean;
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
const STEPS_POST: [Status, string][] = [
  ['new', 'Tasdiqlash'],
  ['accepted', "Yig'ish"],
  ['shipped', 'Pochtada'],
  ['done', 'Oldi'],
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
  const steps = o.method === 'post' ? STEPS_POST : o.method === 'delivery' ? STEPS_DELIVERY : STEPS_PICKUP;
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

/** Pochtaga topshirish: pochta xizmati va trek raqami (mijozga botda boradi). */
function PostSheet({
  o,
  services,
  update,
  onClose,
  onSave,
}: {
  o: Order;
  services: string[];
  update: boolean;
  onClose: () => void;
  onSave: (service: string, track: string) => void;
}) {
  const opts = [...new Set([o.taxi_service ?? '', ...services].filter(Boolean))];
  const [svc, setSvc] = useState(o.taxi_service ?? opts[0] ?? '');
  const [track, setTrack] = useState(o.post_track ?? '');
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md space-y-3 rounded-t-[28px] bg-surface p-5 sm:rounded-[28px]"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[20px] font-bold text-ink">
          {update ? 'Trek raqami' : 'Pochtaga topshirish'} · #{o.number}
        </p>
        <p className="rounded-2xl bg-ink/[0.04] px-4 py-3 text-[14px] text-ink">
          📍 {o.region}, {o.district}
          {o.address ? <span className="block text-warm-gray">{o.address}</span> : null}
        </p>
        <div className="flex flex-wrap gap-2">
          {opts.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSvc(t)}
              className={`rounded-2xl border-2 px-3 py-2 text-[14px] font-semibold ${svc === t ? 'border-rose bg-rose/[0.05] text-ink' : 'border-transparent bg-ink/[0.04] text-ink'}`}
            >
              {t}
              {t === o.taxi_service && <span className="block text-[11px] font-normal text-warm-gray">Mijoz tanlagan</span>}
            </button>
          ))}
        </div>
        <input
          value={track}
          onChange={(e) => setTrack(e.target.value.slice(0, 60))}
          placeholder="Trek raqami (ixtiyoriy)"
          className="h-12 w-full rounded-2xl bg-ink/[0.05] px-4 font-data text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/30"
        />
        <p className="px-1 text-[12px] text-warm-gray">Mijozga botda pochta nomi va trek raqami boradi. Trekni keyin ham qo&apos;shish mumkin.</p>
        <button type="button" onClick={() => onSave(svc, track.trim())} className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white">
          {update ? 'Saqlash va mijozga yuborish' : '📮 Topshirildi — mijozga xabar'}
        </button>
      </div>
    </div>,
    document.body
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
  const [fee, setFee] = useState(o.taxi_fee ? String(Math.round(Number(o.taxi_fee))) : '');
  const [copied, setCopied] = useState(false);
  const [appHint, setAppHint] = useState(false);
  const svc = { name: isOther || !options.length ? other : svcName };
  const to = o.lat != null && o.lng != null ? { lat: Number(o.lat), lng: Number(o.lng) } : null;
  // Buyurtma summasi o'zgarmaydi; taksi narxini mijoz haydovchiga o'zi to'laydi
  const total = Number(o.total);
  const ticket = [
    `Buyurtma #${o.number}`,
    `Mijoz: ${o.customer_name ?? ''} ${o.phone ?? ''}`.trim(),
    to ? `Manzil: https://yandex.uz/maps/?pt=${to.lng},${to.lat}&z=17&l=map` : '',
    o.address ? `Qo'shimcha: ${o.address}` : '',
    pay === 'cash' ? `Mijozdan buyurtma uchun naqd olinsin: ${fmt(total)} so'm` : "Buyurtma to'langan (karta)",
    Number(fee) > 0 ? `Taksi: ${fmt(Number(fee))} so'm — mijoz o'zi to'laydi` : '',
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
          {!isYandex(svc.name) && svc.name.trim() && (to || o.address) && (
            <>
              <button
                type="button"
                onClick={() => {
                  const place = o.address?.trim() || (to ? `${to.lat.toFixed(6)}, ${to.lng.toFixed(6)}` : '');
                  void navigator.clipboard?.writeText(place).catch(() => null);
                  setAppHint(true);
                  const link = taxiAppLink(svc.name, navigator.userAgent);
                  if (link) window.location.href = link;
                }}
                className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-2xl bg-ink text-[15px] font-semibold text-white"
              >
                🚕 {svc.name} uchun manzilni nusxalash
              </button>
              <p className="col-span-2 -mt-1 px-1 text-[12px] leading-snug text-warm-gray">
                {appHint
                  ? `✓ Manzil nusxalandi — ${svc.name} ilovasini oching va «Qayerga» maydoniga qo'ying.`
                  : `${svc.name} manzilni havola orqali qabul qilmaydi (buni faqat Yandex Go qiladi). Manzil nusxalanadi${typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent) ? ' va ilova ochiladi' : ''}.`}
              </p>
            </>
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
          <p className="mb-1.5 px-1 text-[13px] font-semibold text-warm-gray">Taksi narxi, so&apos;m (ixtiyoriy)</p>
          <input
            value={fee}
            onChange={(e) => setFee(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric"
            placeholder="0"
            className="h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30"
          />
          <p className="mt-1.5 px-1 text-[13px] leading-snug text-warm-gray">
            Taksi narxini mijoz haydovchiga o&apos;zi to&apos;laydi — buyurtma summasiga qo&apos;shilmaydi. Mijozga botda «Taksi narxi» bo&apos;lib boradi.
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

export type BotOrder = Order;

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'hozirgina';
  if (m < 60) return `${m} daq oldin`;
  if (m < 24 * 60) return `${Math.round(m / 60)} soat oldin`;
  return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
};

/** Ro'yxat: ixcham qatorlar — bosilsa buyurtma alohida sahifada ochiladi. */
export function BotOrdersList({ orders }: { orders: Order[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('open');
  const isOpen = (o: Order) => !['done', 'cancelled'].includes(o.status);
  const list = useMemo(() => orders.filter((o) => (tab === 'open' ? !['done', 'cancelled'].includes(o.status) : o.status === tab)), [orders, tab]);
  const count = (k: string) => orders.filter((o) => (k === 'open' ? isOpen(o) : o.status === k)).length;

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

      <div className="mx-3 overflow-hidden rounded-[24px] bg-surface sm:mx-0">
        {list.length === 0 && <p className="p-8 text-center text-[15px] text-warm-gray">Buyurtma yo&apos;q</p>}
        {list.map((o, idx) => {
          const [lbl, cls] = LABEL[o.status];
          const pay = o.pay_method ?? 'card';
          const imgs = o.items.filter((i) => i.image).slice(0, 3);
          const qty = o.items.reduce((s, i) => s + i.qty, 0);
          return (
            <Link
              key={o.id}
              href={`/orders/bot/${o.id}`}
              className={`flex items-center gap-3 px-4 py-3 active:bg-ink/[0.03] ${idx ? 'border-t border-ink/[0.06]' : ''}`}
            >
              <span className="relative h-14 w-14 shrink-0">
                {imgs.length ? (
                  imgs.map((i, k) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={k}
                      src={i.image!}
                      alt=""
                      className="absolute h-11 w-11 rounded-xl object-cover ring-2 ring-surface"
                      style={{ left: k * 5, top: k * 5, zIndex: 3 - k }}
                    />
                  ))
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-rose/[0.08] text-rose">
                    <Store size={22} />
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[16px] font-bold text-ink">
                    #{o.number} · {o.customer_name || 'Mijoz'}
                  </span>
                  {o.status === 'new' && <span className="h-2 w-2 shrink-0 rounded-full bg-danger" />}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-warm-gray">
                  {o.method === 'post' ? <PackageIcon size={14} /> : o.method === 'delivery' ? <Truck size={14} /> : <Store size={14} />}
                  {pay === 'cash' ? <Banknote size={14} /> : <CreditCard size={14} />}
                  <span className="truncate">
                    {qty} ta · {o.method === 'post' && o.region ? `${o.region.replace(/ viloyati| Respublikasi/, '')} · ` : ''}
                    {ago(o.created_at)}
                  </span>
                </span>
                <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{lbl}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-data text-[16px] font-bold text-ink">{fmt(o.total)}</span>
                <ChevronRight size={18} className="ml-auto mt-1 text-ink/25" />
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** Bitta buyurtma sahifasi: to'liq ma'lumot va amallar. */
export function BotOrderDetail({
  order: o,
  taxi,
  storeGeo,
  postServices = [],
}: {
  order: Order;
  postServices?: string[];
  taxi: TaxiConfig;
  storeGeo: { lat: number; lng: number } | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [dispatch, setDispatch] = useState<{ update: boolean } | null>(null);
  const [postOpen, setPostOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');

  async function act(action: Action, opts: { reason?: string; taxiUrl?: string; fee?: number | null; taxiService?: string; track?: string } = {}) {
    setBusy(true);
    const r = await changeShopOrderAction(o.id, action, opts).catch((e: Error) => ({ error: e.message }));
    setBusy(false);
    if ('error' in r && r.error) return showToast(r.error, 'error');
    showToast(action === 'accept' ? "Tasdiqlandi — sotuv tranzaksiyalarga qo'shildi" : 'Saqlandi', 'success');
    refreshPendingBotOrders();
    setCancelOpen(false);
    router.refresh();
  }

  const [lbl, cls] = LABEL[o.status];
  const digits = (o.phone ?? '').replace(/\D/g, '');
  const pay = o.pay_method ?? 'card';
  const hasGeo = o.lat != null && o.lng != null;
  const receipts = o.receipt_urls?.length ? o.receipt_urls : o.receipt_url ? [o.receipt_url] : [];
  const chip = 'flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 text-[14px]';
  const btn = 'h-12 rounded-2xl px-4 text-[15px] font-semibold active:scale-[0.98]';

  return (
    <div className={`space-y-3 pb-28 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
      <div data-own-header className="rounded-b-3xl bg-surface px-4 pb-4 pt-3 shadow-sm sm:rounded-3xl">
        <Link href="/orders/bot" className="mb-2 inline-flex items-center gap-1 text-[15px] font-semibold text-rose">
          <ChevronLeft size={18} /> Buyurtmalar
        </Link>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[24px] font-bold leading-tight text-ink">
              #{o.number} · {o.customer_name || 'Mijoz'}
            </p>
            <p className="mt-0.5 text-[13px] text-warm-gray">
              {new Date(o.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
              {o.handled_by ? ` · ${o.handled_by}` : ''}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${cls}`}>{lbl}</span>
        </div>
        <div className="mt-3">
          <Steps o={o} />
        </div>
      </div>

      <section className="mx-3 space-y-3 rounded-[24px] bg-surface p-4 sm:mx-0">
        <div className="flex flex-wrap gap-2">
          {digits && (
            <a href={`tel:+${digits}`} className={`${chip} font-data text-rose`}>
              <Phone size={15} /> {o.phone}
            </a>
          )}
          {o.extra_phone && (
            <a href={`tel:${o.extra_phone.replace(/[^\d+]/g, '')}`} className={`${chip} font-data text-rose`}>
              <Phone size={15} /> {o.extra_phone}
            </a>
          )}
          <span className={`${chip} text-ink`}>
            {pay === 'cash' ? <Banknote size={15} /> : <CreditCard size={15} />}
            {pay === 'cash' ? 'Naqd' : 'Karta (chek)'}
          </span>
          <span className={`${chip} text-ink`}>
            {o.method === 'post' ? <PackageIcon size={15} /> : o.method === 'delivery' ? <Truck size={15} /> : <Store size={15} />}
            {o.method === 'post' ? `Pochta · ${o.taxi_service ?? ''}` : o.method === 'delivery' ? `Yetkazib berish${o.distance_km != null ? ` · ~${Number(o.distance_km)} km` : ''}` : 'Olib ketadi'}
          </span>
        </div>
        {o.method === 'delivery' && (
          <div className="space-y-2">
            {hasGeo && (
              <div className="grid grid-cols-3 gap-2">
                <a href={`https://yandex.uz/maps/?pt=${o.lng},${o.lat}&z=17&l=map`} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-1 rounded-xl bg-rose/[0.08] text-[13px] font-semibold text-rose">
                  <MapPin size={15} /> Yandex
                </a>
                <a href={`https://www.google.com/maps?q=${o.lat},${o.lng}`} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-1 rounded-xl bg-rose/[0.08] text-[13px] font-semibold text-rose">
                  <MapPin size={15} /> Google
                </a>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(`${o.lat},${o.lng}`);
                    showToast('Koordinata nusxalandi', 'success');
                  }}
                  className="flex h-11 items-center justify-center rounded-xl bg-ink/[0.05] text-[13px] font-semibold text-ink"
                >
                  Koordinata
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
        {o.method === 'post' && (
          <div className="space-y-1.5 rounded-2xl bg-ink/[0.03] p-3">
            <p className="text-[15px] font-semibold text-ink">
              📍 {o.region}, {o.district}
            </p>
            {o.address && <p className="text-[14px] text-ink">🏠 {o.address}</p>}
            <p className="text-[14px] text-ink">
              📮 {o.taxi_service} · {o.post_door ? <b>🏠 uygacha</b> : 'punktgacha'}
              {o.post_track ? (
                <>
                  {' '}
                  · Trek: <b className="font-data">{o.post_track}</b>
                </>
              ) : null}
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(
                  [`${o.customer_name ?? ''} ${o.phone ?? ''}`.trim(), `${o.region}, ${o.district}`, o.address ?? '', pay === 'cash' ? `Nalojka: ${fmt(o.total)} so'm` : ''].filter(Boolean).join('\n')
                );
                showToast("Pochta uchun ma'lumot nusxalandi", 'success');
              }}
              className="mt-1 flex h-10 w-full items-center justify-center rounded-xl bg-ink/[0.06] text-[13px] font-semibold text-ink"
            >
              📋 Pochta uchun nusxalash (ism, telefon, manzil)
            </button>
          </div>
        )}
        {o.comment && <p className="rounded-xl bg-amber/[0.08] px-3 py-2 text-[14px] text-ink">💬 {o.comment}</p>}
      </section>

      <section className="mx-3 rounded-[24px] bg-surface p-4 sm:mx-0">
        {o.items.map((i) => (
          <div key={i.id} className="flex items-center gap-3 border-b border-ink/[0.06] py-2.5 last:border-0">
            <button
              type="button"
              onClick={() => i.image && setPhoto(i.image)}
              className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-ink/[0.04] text-warm-gray"
              aria-label={i.name}
            >
              {i.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <Store size={20} />
              )}
            </button>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15px] font-medium leading-snug text-ink">{i.name}</span>
              <span className="text-[13px] text-warm-gray">
                {fmt(i.price)} × {i.qty}
              </span>
            </span>
            <span className="shrink-0 font-data text-[15px] font-bold text-ink">{fmt(i.price * i.qty)}</span>
          </div>
        ))}
        <div className="mt-2 space-y-1 rounded-2xl bg-ink/[0.03] p-3 text-[14px]">
          {o.delivery_fee > 0 && (
            <div className="flex justify-between text-warm-gray">
              <span>{o.method === 'post' ? 'Pochta' : 'Yetkazish'}</span>
              <span className="font-data">{fmt(o.delivery_fee)}</span>
            </div>
          )}
          {Number(o.taxi_fee) > 0 && (
            <div className="flex justify-between text-warm-gray">
              <span>🚕 Taksi (mijoz o&apos;zi to&apos;laydi)</span>
              <span className="font-data">{fmt(Number(o.taxi_fee))}</span>
            </div>
          )}
          <div className="flex justify-between text-[17px] font-bold text-ink">
            <span>{pay === 'cash' ? 'Naqd olinadi' : "Kartaga o'tkazildi"}</span>
            <span className="font-data">{fmt(o.total)} so&apos;m</span>
          </div>
        </div>
        {receipts.length > 0 && (
          <div className="mt-3 flex gap-2">
            {receipts.map((u, i) => (
              <button key={u} type="button" onClick={() => setPhoto(u)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink/[0.06] text-[14px] font-semibold text-ink">
                🧾 {receipts.length > 1 ? `Chek ${i + 1}` : "Chekni ko'rish"}
              </button>
            ))}
          </div>
        )}
        {o.status === 'cancelled' && o.cancel_reason && <p className="mt-3 rounded-xl bg-danger/[0.08] px-3 py-2 text-[14px] text-danger">Sabab: {o.cancel_reason}</p>}
      </section>

      {/* Bekor qilish — shu sahifaning o'zida, sabab ixtiyoriy */}
      {cancelOpen && o.status === 'new' && (
        <section className="mx-3 space-y-2 rounded-[24px] bg-surface p-4 ring-2 ring-danger/20 sm:mx-0">
          <p className="text-[16px] font-bold text-ink">Bekor qilish sababi</p>
          <p className="text-[13px] text-warm-gray">Mijozga botda «Sabab: …» bo&apos;lib boradi. Yozmasangiz — sababsiz bekor qilinadi.</p>
          <div className="flex flex-wrap gap-2">
            {CANCEL_REASONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setReason((r) => (r === t ? '' : t))}
                className={`rounded-full px-3 py-2 text-[13px] font-semibold ${reason === t ? 'bg-danger text-white' : 'bg-ink/[0.05] text-ink'}`}
              >
                {t}
              </button>
            ))}
          </div>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value.slice(0, 200))}
            rows={2}
            placeholder="Yoki o'zingiz yozing…"
            className="w-full resize-none rounded-2xl bg-ink/[0.05] p-3 text-[16px] text-ink outline-none focus:ring-2 focus:ring-danger/30"
          />
          <div className="flex gap-2">
            <button type="button" onClick={() => setCancelOpen(false)} className={`${btn} bg-ink/[0.06] text-ink`}>
              Orqaga
            </button>
            <button type="button" onClick={() => act('cancel', { reason: reason.trim() })} className={`${btn} flex-1 bg-danger text-white`}>
              {reason.trim() ? 'Bekor qilish' : 'Sababsiz bekor qilish'}
            </button>
          </div>
        </section>
      )}

      {o.status !== 'new' && !['done', 'cancelled'].includes(o.status) && (
        <p className="mx-4 text-[12px] leading-snug text-warm-gray">
          Sotuv tranzaksiyalarga yozilgan. Mijoz rad etsa — Tranzaksiyalar bo&apos;limidan shu sotuvga «Qaytarish» qiling.
        </p>
      )}

      {/* Pastdagi asosiy amal */}
      {!['done', 'cancelled'].includes(o.status) && !cancelOpen && (
        <div className="fixed inset-x-0 bottom-[calc(68px+max(env(safe-area-inset-bottom),30px))] z-30 px-4 pb-2 sm:static sm:px-0">
          <div className="mx-auto flex max-w-xl gap-2 rounded-[22px] bg-surface/95 p-2 shadow-[0_8px_30px_rgba(15,23,42,0.15)] backdrop-blur">
            {o.status === 'new' && (
              <>
                <button type="button" onClick={() => setCancelOpen(true)} className={`${btn} bg-danger/10 text-danger`}>
                  Bekor qilish
                </button>
                <button type="button" onClick={() => act('accept')} className={`${btn} flex-1 bg-rose text-white`}>
                  ✅ Tasdiqlash
                </button>
              </>
            )}
            {o.status === 'accepted' && o.method === 'delivery' && (
              <button type="button" onClick={() => setDispatch({ update: false })} className={`${btn} flex-1 bg-rose text-white`}>
                🚚 Yetkazishga berish
              </button>
            )}
            {o.status === 'accepted' && o.method === 'post' && (
              <button type="button" onClick={() => setPostOpen(true)} className={`${btn} flex-1 bg-rose text-white`}>
                📮 Pochtaga topshirildi
              </button>
            )}
            {o.status === 'accepted' && o.method === 'pickup' && (
              <button type="button" onClick={() => act('ready')} className={`${btn} flex-1 bg-rose text-white`}>
                📦 Tayyor
              </button>
            )}
            {o.status === 'shipped' && (
              <>
                <button
                  type="button"
                  onClick={() => (o.method === 'post' ? setPostOpen(true) : setDispatch({ update: true }))}
                  className={`${btn} bg-ink/[0.06] text-ink`}
                >
                  {o.method === 'post' ? '🔢 Trek' : '🚕 Taksi'}
                </button>
                <button type="button" onClick={() => act('done')} className={`${btn} flex-1 bg-rose text-white`}>
                  ✅ {o.method === 'post' ? 'Mijoz oldi' : 'Mijozga yetkazildi'}
                </button>
              </>
            )}
            {o.status === 'ready' && (
              <button type="button" onClick={() => act('done')} className={`${btn} flex-1 bg-rose text-white`}>
                ✅ Topshirildi
              </button>
            )}
          </div>
        </div>
      )}

      {postOpen && (
        <PostSheet
          o={o}
          services={postServices}
          update={o.status === 'shipped'}
          onClose={() => setPostOpen(false)}
          onSave={(service, track) => {
            setPostOpen(false);
            void act(o.status === 'shipped' ? 'taxi' : 'shipped', { taxiService: service, track });
          }}
        />
      )}

      {dispatch && (
        <DispatchSheet
          o={o}
          update={dispatch.update}
          taxi={taxi}
          storeGeo={storeGeo}
          onClose={() => setDispatch(null)}
          onSave={(url, fee, service) => {
            const upd = dispatch.update;
            setDispatch(null);
            void act(upd ? 'taxi' : 'shipped', { taxiUrl: url, fee, taxiService: service });
          }}
        />
      )}

      {photo &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4" onClick={() => setPhoto(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
            <button type="button" aria-label="Yopish" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white">
              <X size={22} />
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
