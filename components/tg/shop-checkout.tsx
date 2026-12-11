'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import { Banknote, Camera, Check, ChevronLeft, ChevronRight, Copy, CreditCard, ImageOff, LocateFixed, MapPin, Minus, Package, Plus, Store, Trash2, Truck, X } from 'lucide-react';
import { UZ_REGIONS } from '@/lib/uz-regions';

import { deliveryQuote, type FeeRule } from '@/lib/shop-orders/fee';
import { formatPhoneInput } from '@/lib/phone';

const LocationPicker = dynamic(() => import('@/components/maps/leaflet-map').then((m) => m.LocationPicker), { ssr: false });
import { tgMyShopOrdersAction, tgPlaceShopOrderAction, tgPostQuotesAction, type PublicProduct } from '@/lib/actions/telegram-webapp';

export type ShopCfg = FeeRule & {
  pickup: boolean;
  delivery: boolean;
  note: string | null;
  card: string;
  cardName: string | null;
  cash: boolean;
  post?: boolean;
  postServices?: string[];
  postFee?: number;
  postCod?: boolean;
};
type Method = 'pickup' | 'delivery' | 'post';
const ls = (k: string) => {
  try {
    return localStorage.getItem(k) ?? '';
  } catch {
    return '';
  }
};

/** Xarita ko'rinishi: tanlangan joy (OSM plitkalari) yoki «xaritadan belgilang» namunasi. */
function MapThumb({ geo, height = 132 }: { geo: Geo | null; height?: number }) {
  if (!geo) {
    return (
      <span className="relative block overflow-hidden" style={{ height }}>
        <svg viewBox="0 0 320 132" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
          <rect width="320" height="132" fill="#eef1f6" />
          <path d="M-10 92 C60 70 110 110 180 84 S300 60 340 76" stroke="#fff" strokeWidth="14" fill="none" />
          <path d="M70 -10 L120 150" stroke="#fff" strokeWidth="10" />
          <path d="M230 -10 C215 50 250 90 236 150" stroke="#fff" strokeWidth="8" />
          <rect x="18" y="14" width="44" height="30" rx="6" fill="#dde6d5" />
          <rect x="250" y="16" width="52" height="34" rx="6" fill="#dde6d5" />
          <rect x="140" y="98" width="60" height="26" rx="6" fill="#e6e1d6" />
        </svg>
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
          <MapPin size={34} className="fill-rose text-white drop-shadow" />
        </span>
      </span>
    );
  }
  const z = 15;
  const n = 2 ** z;
  const xf = ((geo.lng + 180) / 360) * n;
  const lat = (geo.lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n;
  const x0 = Math.floor(xf) - 1;
  const y0 = Math.floor(yf) - 1;
  // Nuqta markazda turishi uchun 3×3 plitkani suramiz
  const px = (xf - x0) * 256;
  const py = (yf - y0) * 256;
  return (
    <span className="relative block overflow-hidden bg-[#eef1f6]" style={{ height }}>
      <span className="absolute left-1/2 top-1/2" style={{ width: 768, height: 768, transform: `translate(${-px}px, ${-py}px)` }}>
        {[0, 1, 2].flatMap((dy) =>
          [0, 1, 2].map((dx) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${dx}-${dy}`}
              src={`https://tile.openstreetmap.org/${z}/${x0 + dx}/${y0 + dy}.png`}
              alt=""
              draggable={false}
              className="absolute h-64 w-64 max-w-none"
              style={{ left: dx * 256, top: dy * 256 }}
            />
          ))
        )}
      </span>
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
        <MapPin size={34} className="fill-rose text-white drop-shadow" />
      </span>
    </span>
  );
}

/** Ro'yxatdan tanlash oynasi (qidiruv bilan) — viloyat / tuman. */
function PickSheet({ title, items, value, onPick, onClose }: { title: string; items: string[]; value: string; onPick: (v: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const norm = (x: string) => x.toLowerCase().replace(/[ʻʼ'`‘’]/g, '');
  const list = q.trim() ? items.filter((x) => norm(x).includes(norm(q.trim()))) : items;
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end bg-black/40" onClick={onClose}>
      <div
        className="flex max-h-[82vh] w-full flex-col rounded-t-[28px] bg-porcelain"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)', animation: 'sheet-up .25s cubic-bezier(.16,1,.3,1)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-ink/15" />
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <p className="text-[19px] font-bold text-ink">{title}</p>
          <button type="button" onClick={onClose} aria-label="Yopish" className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.06]">
            <X size={18} />
          </button>
        </div>
        {items.length > 8 && (
          <div className="px-4 pb-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Qidirish…"
              className="h-11 w-full rounded-xl bg-surface px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/30"
            />
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-4">
          <div className="overflow-hidden rounded-2xl bg-surface">
            {list.map((x, i) => (
              <button
                key={x}
                type="button"
                onClick={() => onPick(x)}
                className={`flex w-full items-center justify-between px-4 py-3.5 text-left text-[16px] active:bg-ink/[0.04] ${i ? 'border-t border-ink/[0.06]' : ''} ${x === value ? 'font-semibold text-rose' : 'text-ink'}`}
              >
                {x}
                {x === value && <Check size={18} />}
              </button>
            ))}
            {!list.length && <p className="px-4 py-6 text-center text-[14px] text-warm-gray">Topilmadi</p>}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
type Geo = { lat: number; lng: number };

/** Yetkazish joyini xaritada tanlash va tasdiqlash. */
function GeoSheet({ value, onDone, onClose }: { value: Geo | null; onDone: (g: Geo) => void; onClose: () => void }) {
  const [geo, setGeo] = useState<Geo | null>(value);
  const [label, setLabel] = useState('');
  const [locating, setLocating] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!value) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function locate() {
    if (!navigator.geolocation) return setErr("Telefon joylashuvni bermadi — xaritada belgilang");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo({ lat: p.coords.latitude, lng: p.coords.longitude });
        setLocating(false);
        setErr('');
      },
      () => {
        setLocating(false);
        setErr("Joylashuvga ruxsat berilmadi — xaritani surib belgilang");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function reverse(v: Geo) {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&lat=${v.lat}&lon=${v.lng}`, { headers: { 'Accept-Language': 'uz,ru' } });
      const j = (await r.json()) as { address?: Record<string, string>; display_name?: string };
      const a = j.address ?? {};
      setLabel([a.city || a.town || a.village || a.state, a.suburb || a.neighbourhood, [a.road, a.house_number].filter(Boolean).join(' ')].filter(Boolean).join(', ') || j.display_name || '');
    } catch {}
  }

  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-surface">
      <div className="flex items-center gap-2 px-2 py-2">
        <button type="button" aria-label="Yopish" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full text-rose">
          <X size={22} />
        </button>
        <p className="flex-1 text-[18px] font-bold text-ink">Yetkazish joyi</p>
      </div>
      <div className="relative flex-1 px-3">
        {geo || !locating ? (
          <LocationPicker
            value={geo}
            onChange={(v) => {
              setGeo(v);
              void reverse(v);
            }}
            className="h-full w-full overflow-hidden rounded-3xl"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-warm-gray">Joylashuv aniqlanmoqda…</div>
        )}
        <button
          type="button"
          onClick={locate}
          className="absolute left-6 top-3 z-[500] flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-[14px] font-semibold text-rose shadow-lg"
        >
          <LocateFixed size={18} className={locating ? 'animate-pulse' : ''} /> Hozirgi joyim
        </button>
      </div>
      <div className="space-y-2 px-4 pt-3" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}>
        <div className="flex items-center gap-3 rounded-2xl bg-ink/[0.04] px-4 py-3">
          <MapPin size={18} className="shrink-0 text-rose" />
          <span className="min-w-0 flex-1 text-[15px] leading-snug text-ink">{err || label || "Xaritani surib, belgini uyingiz ustiga qo'ying"}</span>
        </div>
        <button
          type="button"
          disabled={!geo}
          onClick={() => geo && onDone(geo)}
          className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
        >
          Shu joyni tasdiqlash
        </button>
      </div>
    </div>
  );
}
export type CartLine = { p: PublicProduct; qty: number };

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

/** Chek suratini kichraytirish (eng uzun tomoni 1400 px, JPEG). */
function shrink(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 1400 / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k);
        c.height = Math.round(im.height * k);
        c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = rej;
      im.src = String(fr.result);
    };
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
}

function Stepper({ qty, max, onChange }: { qty: number; max: number; onChange: (q: number) => void }) {
  return (
    <div className="flex h-10 items-center rounded-full bg-rose/[0.08] text-rose">
      <button type="button" aria-label="Kamaytirish" onClick={() => onChange(qty - 1)} className="flex h-10 w-10 items-center justify-center active:scale-90">
        {qty <= 1 ? <Trash2 size={17} /> : <Minus size={18} />}
      </button>
      <span className="min-w-[28px] text-center font-data text-[16px] font-bold">{qty}</span>
      <button
        type="button"
        aria-label="Ko'paytirish"
        disabled={qty >= max}
        onClick={() => onChange(qty + 1)}
        className="flex h-10 w-10 items-center justify-center active:scale-90 disabled:opacity-30"
      >
        <Plus size={18} />
      </button>
    </div>
  );
}

/** Chapga surib o'chirish: qizil «O'chirish» tugmasi ochiladi, o'chirish — faqat uni bosganda. */
function SwipeRow({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  const [x, setX] = useState(0);
  const [gone, setGone] = useState(false);
  const st = useRef<{ x0: number; y0: number; base: number; lock: 'h' | 'v' | null } | null>(null);
  const W = 96;
  const remove = () => {
    setGone(true);
    setTimeout(onDelete, 220);
  };
  return (
    <div className={`relative overflow-hidden rounded-[24px] transition-all duration-200 ${gone ? 'max-h-0 opacity-0' : 'max-h-[300px]'}`}>
      <button
        type="button"
        onClick={remove}
        tabIndex={x < 0 ? 0 : -1}
        className="absolute inset-y-0 right-0 flex w-[120px] flex-col items-center justify-center gap-1 rounded-r-[24px] bg-danger pl-6 text-[13px] font-semibold text-white"
        aria-label="O'chirish"
      >
        <Trash2 size={22} />
        O&apos;chirish
      </button>
      <div
        className="relative bg-surface"
        style={{ transform: `translateX(${gone ? -600 : x}px)`, transition: st.current ? 'none' : 'transform 0.25s ease', touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          st.current = { x0: e.clientX, y0: e.clientY, base: x, lock: null };
        }}
        onPointerMove={(e) => {
          const s = st.current;
          if (!s) return;
          const dx = e.clientX - s.x0;
          const dy = e.clientY - s.y0;
          if (!s.lock) {
            if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
            s.lock = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
            if (s.lock === 'h') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }
          if (s.lock !== 'h') return;
          // Tugma kengligidan ortiq surilmaydi (ozgina «rezina» bilan)
          const nx = s.base + dx;
          setX(Math.min(0, nx < -W ? -W + (nx + W) * 0.15 : nx));
        }}
        onPointerUp={() => {
          const s = st.current;
          st.current = null;
          if (!s || s.lock !== 'h') return;
          setX(x < -W / 2 ? -W : 0);
        }}
        onPointerCancel={() => {
          st.current = null;
          setX(0);
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function QtyControl({ line, product, onChange }: { line: CartLine | undefined; product: PublicProduct; onChange: (q: number) => void }) {
  if (!line)
    return (
      <button
        type="button"
        onClick={() => onChange(1)}
        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-rose text-[14px] font-semibold text-white active:scale-95"
      >
        <Plus size={17} /> Savatga
      </button>
    );
  return (
    <div className="flex justify-center">
      <Stepper qty={line.qty} max={Math.floor(product.qty)} onChange={onChange} />
    </div>
  );
}

export function ShopCheckout({
  slug,
  storeName,
  cfg,
  cart,
  setQty,
  clear,
  initData,
  onClose,
}: {
  slug: string;
  storeName: string;
  cfg: ShopCfg;
  cart: CartLine[];
  setQty: (id: string, q: number) => void;
  clear: () => void;
  initData: () => string;
  onClose: () => void;
}) {
  const [step, setStep] = useState<'cart' | 'details' | 'pay' | 'done'>('cart');
  const postServices = cfg.postServices ?? [];
  const [method, setMethod] = useState<Method>(cfg.pickup ? 'pickup' : cfg.delivery ? 'delivery' : 'post');
  const [region, setRegion] = useState(() => (UZ_REGIONS.some((r) => r.name === ls('merko-region')) ? ls('merko-region') : ''));
  const [district, setDistrict] = useState(() => {
    const d = ls('merko-district');
    return UZ_REGIONS.find((r) => r.name === ls('merko-region'))?.districts.some((x) => x[1] === d) ? d : '';
  });
  const [postSvc, setPostSvc] = useState(() => ls('merko-post'));
  type Quote = { service: string; price: number | null; days: string | null; auto: boolean; door: boolean; note?: string };
  const [postDoor, setPostDoor] = useState(() => ls('merko-post-door') === '1');
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [postAddr, setPostAddr] = useState(() => ls('merko-post-addr'));
  const [pick, setPick] = useState<'region' | 'district' | null>(null);
  const [address, setAddress] = useState(() => {
    try {
      return localStorage.getItem('merko-addr') ?? '';
    } catch {
      return '';
    }
  });
  const [comment, setComment] = useState('');
  const [pay, setPay] = useState<'cash' | 'card'>(cfg.cash ? 'cash' : 'card');
  // Viloyatga: naqd faqat «pochtada olganda to'lash» yoqilgan bo'lsa
  const cashOk = method === 'post' ? !!cfg.postCod : cfg.cash;
  const cardOk = !!cfg.card;
  useEffect(() => {
    if (pay === 'cash' && !cashOk && cardOk) setPay('card');
    if (pay === 'card' && !cardOk && cashOk) setPay('cash');
  }, [pay, cashOk, cardOk]);
  const [geo, setGeo] = useState<Geo | null>(() => {
    try {
      const g = JSON.parse(localStorage.getItem('merko-geo') ?? 'null');
      return g && typeof g.lat === 'number' && typeof g.lng === 'number' ? g : null;
    } catch {
      return null;
    }
  });
  // Avval tasdiqlangan joy eslab qolinadi — qayta tasdiqlash shart emas (o'zgartirish mumkin)
  const [geoOk, setGeoOk] = useState(() => {
    try {
      return !!localStorage.getItem('merko-geo');
    } catch {
      return false;
    }
  });
  const [phone2, setPhone2] = useState(() => {
    try {
      return localStorage.getItem('merko-phone2') ?? '';
    } catch {
      return '';
    }
  });
  const [picking, setPicking] = useState(false);
  const [receipts, setReceipts] = useState<string[]>([]);
  const receipt = receipts[0] ?? null;
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [number, setNumber] = useState<number | null>(null);

  const subtotal = cart.reduce((s, l) => s + l.p.price * l.qty, 0);
  const quote = method === 'delivery' && geo && geoOk ? deliveryQuote(cfg, geo.lat, geo.lng) : null;
  const quoteErr = quote && 'error' in quote ? quote.error : '';
  const postQuote = quotes?.find((q) => q.service === postSvc) ?? null;
  const fee = method === 'delivery' ? (quote && !('error' in quote) ? quote.fee : cfg.perKm > 0 ? 0 : cfg.fee) : method === 'post' ? postQuote?.price ?? 0 : 0;
  const km = quote && !('error' in quote) ? quote.km : null;
  const total = subtotal + fee;
  const count = cart.reduce((s, l) => s + l.qty, 0);

  // Viloyatga: tanlangan manzilgacha pochtalar narxi (pochtalar kalkulyatori orqali)
  const itemCount = cart.reduce((s, l) => s + l.qty, 0);
  useEffect(() => {
    if (method !== 'post' || !region || !district) {
      setQuotes(null);
      return;
    }
    let live = true;
    setQuoting(true);
    tgPostQuotesAction(initData(), slug, region, district, itemCount, postDoor)
      .then((r) => {
        if (!live) return;
        const list = 'quotes' in r ? (r.quotes as Quote[]) : [];
        setQuotes(list);
        setPostSvc((cur) => {
          if (list.some((q) => q.service === cur)) return cur;
          const priced = list.filter((q) => q.price != null).sort((a, b) => a.price! - b.price!);
          return (priced[0] ?? list[0])?.service ?? '';
        });
      })
      .catch(() => live && setQuotes([]))
      .finally(() => live && setQuoting(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, region, district, itemCount, slug, postDoor]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (step === 'cart' && cart.length === 0) onClose();
  }, [cart.length, step, onClose]);

  function copy(text: string, key: string) {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  }

  async function submit() {
    if (pay === 'card' && !receipt) return setErr('Chek suratini yuklang');
    setErr('');
    setSending(true);
    const r = await tgPlaceShopOrderAction(initData(), slug, {
      items: cart.map((l) => ({ id: l.p.id, qty: l.qty })),
      method,
      pay,
      region: method === 'post' ? region : '',
      district: method === 'post' ? district : '',
      postService: method === 'post' ? postSvc : '',
      postDoor: method === 'post' && postDoor,
      lat: method === 'delivery' ? geo?.lat ?? null : null,
      lng: method === 'delivery' ? geo?.lng ?? null : null,
      address: method === 'post' ? postAddr : address,
      comment,
      extraPhone: phone2,
      receipt: pay === 'card' ? receipt ?? '' : '',
      receipts: pay === 'card' ? receipts : [],
    }).catch(() => ({ error: "Internet bilan muammo — qayta urinib ko'ring" }));
    setSending(false);
    if ('error' in r) return setErr(r.error);
    try {
      if (method === 'post') {
        localStorage.setItem('merko-region', region);
        localStorage.setItem('merko-district', district);
        localStorage.setItem('merko-post', postSvc);
        localStorage.setItem('merko-post-addr', postAddr);
        localStorage.setItem('merko-post-door', postDoor ? '1' : '0');
      }
      if (method === 'delivery') {
        localStorage.setItem('merko-addr', address);
        if (geo) localStorage.setItem('merko-geo', JSON.stringify(geo));
      }
      if (phone2.replace(/\D/g, '').length >= 9) localStorage.setItem('merko-phone2', phone2);
      else localStorage.removeItem('merko-phone2');
    } catch {}
    setNumber(r.number);
    setStep('done');
    clear();
  }

  const postReady = !!region && !!district && !!postQuote && !quoting;
  const canNext =
    cart.length > 0 && (method === 'pickup' || (method === 'post' ? postReady : !!geo && geoOk && !quoteErr)) && ((pay === 'cash' && cashOk) || (pay === 'card' && cardOk));
  const regionDistricts = UZ_REGIONS.find((r) => r.name === region)?.districts ?? [];

  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-porcelain">
      <div className="flex items-center gap-2 bg-surface px-2 py-2 shadow-sm">
        <button
          type="button"
          aria-label="Orqaga"
          onClick={() => (step === 'pay' ? setStep('details') : step === 'details' ? setStep('cart') : onClose())}
          className="flex h-11 w-11 items-center justify-center rounded-full text-rose"
        >
          {step === 'pay' || step === 'details' ? <ChevronLeft size={24} /> : <X size={22} />}
        </button>
        <p className="flex-1 truncate text-[18px] font-bold text-ink">{step === 'cart' ? 'Savat' : step === 'details' ? 'Rasmiylashtirish' : step === 'pay' ? "To'lov" : storeName}</p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-32 pt-4">
        <div className="mx-auto max-w-md space-y-3">
          {step === 'cart' && (
            <>
              <div className="flex items-baseline justify-between px-1">
                <p className="text-[24px] font-bold text-ink">{count} ta mahsulot</p>
                <p className="text-[12px] text-warm-gray">O&apos;chirish uchun chapga suring</p>
              </div>
              <div className="space-y-3">
                {cart.map((l) => (
                  <SwipeRow key={l.p.id} onDelete={() => setQty(l.p.id, 0)}>
                    <div className="flex gap-3.5 p-3">
                      <span className="flex h-[96px] w-[96px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-ink/[0.04] text-warm-gray">
                        {l.p.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={l.p.image} alt="" className="h-full w-full object-cover" draggable={false} />
                        ) : (
                          <ImageOff size={26} />
                        )}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                        <p className="line-clamp-2 text-[16px] font-semibold leading-snug text-ink">{l.p.name}</p>
                        <div className="flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-data text-[19px] font-bold leading-tight text-ink">{fmt(l.p.price * l.qty)}</p>
                            {l.qty > 1 && <p className="font-data text-[12px] text-warm-gray">{fmt(l.p.price)} × {l.qty}</p>}
                          </div>
                          <Stepper qty={l.qty} max={Math.floor(l.p.qty)} onChange={(q) => setQty(l.p.id, q)} />
                        </div>
                      </div>
                    </div>
                  </SwipeRow>
                ))}
              </div>
              <div className="space-y-2 rounded-[24px] bg-surface p-4">
                <div className="flex justify-between text-[15px] text-warm-gray">
                  <span>Mahsulotlar ({count} ta)</span>
                  <span className="font-data">{fmt(subtotal)} so&apos;m</span>
                </div>
                <div className="flex justify-between border-t border-ink/[0.06] pt-2 text-[20px] font-bold text-ink">
                  <span>Jami</span>
                  <span className="font-data">{fmt(subtotal)} so&apos;m</span>
                </div>
              </div>
            </>
          )}

          {step === 'details' && (
            <>
              <p className="px-1 text-[13px] font-semibold text-warm-gray">Qanday olasiz?</p>
              <div className="overflow-hidden rounded-[22px] bg-surface">
                {(
                  [
                    ['pickup', "Do'kondan olib ketaman", Store, cfg.pickup, 'Bepul'],
                    ['delivery', 'Yetkazib bering', Truck, cfg.delivery, cfg.perKm > 0 ? 'Shahar ichida · masofaga qarab' : cfg.fee ? `Shahar ichida · ${fmt(cfg.fee)} so'm` : 'Shahar ichida · taksi narxida'],
                    ['post', 'Viloyatga pochta orqali', Package, !!cfg.post, `${postServices.join(', ')} · narxi manzilga qarab`],
                  ] as const
                )
                  .filter((x) => x[3])
                  .map(([k, label, Icon, , hint], i) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMethod(k)}
                      className={`flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-ink/[0.03] ${i ? 'border-t border-ink/[0.06]' : ''}`}
                    >
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${method === k ? 'bg-rose text-white' : 'bg-rose/[0.08] text-rose'}`}>
                        <Icon size={19} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold text-ink">{label}</span>
                        <span className="block truncate text-[12px] text-warm-gray">{hint}</span>
                      </span>
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${method === k ? 'border-rose bg-rose text-white' : 'border-ink/20'}`}>
                        {method === k && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  ))}
              </div>
              {method === 'post' && (
                <>
                  <div className="overflow-hidden rounded-[22px] bg-surface">
                    {(
                      [
                        ['region', 'Viloyat', region || 'Tanlang', true],
                        ['district', 'Tuman / shahar', district || (region ? 'Tanlang' : 'Avval viloyatni tanlang'), !!region],
                      ] as const
                    ).map(([k, label, value, on], i) => (
                      <button
                        key={k}
                        type="button"
                        disabled={!on}
                        onClick={() => setPick(k)}
                        className={`flex w-full items-center gap-3 px-4 py-3.5 text-left disabled:opacity-50 ${i ? 'border-t border-ink/[0.06]' : ''}`}
                      >
                        <MapPin size={19} className="shrink-0 text-rose" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] text-warm-gray">{label}</span>
                          <span className={`block truncate text-[16px] ${(k === 'region' ? region : district) ? 'font-semibold text-ink' : 'text-warm-gray'}`}>{value}</span>
                        </span>
                        <ChevronRight size={18} className="shrink-0 text-ink/30" />
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-2xl bg-ink/[0.06] p-1">
                    {(
                      [
                        [false, 'Pochta punktigacha'],
                        [true, 'Uygacha'],
                      ] as const
                    ).map(([v, label]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setPostDoor(v)}
                        className={`h-11 rounded-xl text-[14px] font-semibold transition-colors ${postDoor === v ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {region && district && (
                    <>
                      <p className="px-1 pt-1 text-[13px] font-semibold text-warm-gray">Pochtani tanlang</p>
                      <div className="overflow-hidden rounded-[22px] bg-surface">
                        {quoting && (
                          <div className="flex items-center gap-3 px-4 py-4 text-[14px] text-warm-gray">
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-rose/25 border-t-rose" />
                            Pochta narxlari hisoblanmoqda…
                          </div>
                        )}
                        {!quoting && quotes && quotes.length === 0 && (
                          <p className="px-4 py-4 text-[14px] leading-snug text-warm-gray">Bu manzilga do&apos;kon yuboradigan pochta topilmadi. Boshqa tumanni tanlang yoki do&apos;konga qo&apos;ng&apos;iroq qiling.</p>
                        )}
                        {!quoting &&
                          quotes?.map((q, i) => (
                            <button
                              key={q.service}
                              type="button"
                              onClick={() => setPostSvc(q.service)}
                              className={`flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-ink/[0.03] ${i ? 'border-t border-ink/[0.06]' : ''}`}
                            >
                              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${postSvc === q.service ? 'border-rose bg-rose text-white' : 'border-ink/20'}`}>
                                {postSvc === q.service && <Check size={14} strokeWidth={3} />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[15px] font-semibold text-ink">{q.service}</span>
                                <span className="block text-[12px] text-warm-gray">
                                  {q.price == null
                                    ? [q.note ?? "Narxi olganda to'lanadi", q.days].filter(Boolean).join(' · ')
                                    : [q.door ? '🏠 Uygacha' : postDoor ? 'Uyga yetkazmaydi — punktgacha' : 'Punktgacha', q.days].filter(Boolean).join(' · ')}
                                </span>
                              </span>
                              <span className={`shrink-0 font-data text-[16px] font-bold ${q.price == null ? 'text-warm-gray' : 'text-ink'}`}>
                                {q.price == null ? <span className="text-[13px] font-semibold">Olganda</span> : `${fmt(q.price)} so'm`}
                              </span>
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                  <textarea
                    value={postAddr}
                    onChange={(e) => setPostAddr(e.target.value.slice(0, 300))}
                    rows={2}
                    placeholder={postDoor ? "Manzil (ixtiyoriy): mahalla, ko'cha, uy, xonadon" : "Manzil yoki pochta bo'limi (ixtiyoriy)"}
                    className="w-full resize-none rounded-2xl bg-surface p-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/30"
                  />
                  <p className="px-1 text-[12px] leading-snug text-warm-gray">
                    Pochta narxi taxminiy, pochtalar kalkulyatori bo&apos;yicha hisoblangan va jamiga qo&apos;shilgan. Yuborilgach, botga trek raqami keladi.
                  </p>
                </>
              )}
              {method === 'delivery' && (
                <>
                  {cfg.note && <p className="px-1 text-[13px] text-warm-gray">{cfg.note}</p>}
                  <button
                    type="button"
                    onClick={() => setPicking(true)}
                    className={`block w-full overflow-hidden rounded-[22px] text-left ${geo && geoOk ? 'bg-surface' : 'bg-surface ring-2 ring-rose/40'}`}
                  >
                    <MapThumb geo={geo && geoOk ? geo : null} />
                    <span className="flex items-center gap-3 p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose text-white">
                      <MapPin size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-ink">{geo && geoOk ? 'Yetkazish joyi ✓' : 'Yetkazish manzilini xaritadan belgilang'}</span>
                      <span className="block text-[13px] text-warm-gray">
                        {geo && geoOk
                          ? km != null
                            ? `~${km} km · yetkazish ${fee ? `${fmt(fee)} so'm` : 'taksi narxida'}`
                            : "O'zgartirish uchun bosing"
                          : 'Xaritani bosing va uyingizni belgilang'}
                      </span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-ink/30" />
                    </span>
                  </button>
                  {quoteErr && <p className="rounded-2xl bg-danger/[0.08] p-3 text-[14px] leading-snug text-danger">{quoteErr}</p>}
                  <textarea
                    value={address}
                    onChange={(e) => setAddress(e.target.value.slice(0, 300))}
                    rows={2}
                    placeholder="Qo'shimcha: podyezd, qavat, xonadon, mo'ljal"
                    className="w-full resize-none rounded-2xl bg-surface p-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/30"
                  />
                </>
              )}
              {cashOk && cardOk && (
                <>
                  <p className="px-1 pt-1 text-[13px] font-semibold text-warm-gray">To&apos;lov turi</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['cash', 'Naqd', Banknote, method === 'delivery' ? "Kuryerga to'laysiz" : method === 'post' ? "Pochtada olganda" : "Olganda to'laysiz"],
                        ['card', 'Karta', CreditCard, "O'tkazma + chek"],
                      ] as const
                    ).map(([k, label, Icon, hint]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPay(k)}
                        className={`flex flex-col items-start gap-1 rounded-2xl border-2 bg-surface p-3 text-left ${pay === k ? 'border-rose' : 'border-transparent'}`}
                      >
                        <Icon size={22} className="text-rose" />
                        <span className="text-[15px] font-semibold text-ink">{label}</span>
                        <span className="text-[12px] text-warm-gray">{hint}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {!(cashOk && cardOk) && (
                <p className="px-1 pt-1 text-[13px] text-warm-gray">To&apos;lov: {cashOk ? 'naqd' : "kartaga o'tkazma"}</p>
              )}
              <input
                value={phone2}
                onChange={(e) => setPhone2(formatPhoneInput(e.target.value))}
                type="tel"
                inputMode="tel"
                placeholder="Qo'shimcha telefon (ixtiyoriy)"
                className="h-14 w-full rounded-2xl bg-surface px-4 font-data text-[16px] text-ink outline-none placeholder:font-sans placeholder:text-warm-gray focus:ring-2 focus:ring-rose/30"
              />
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 500))}
                placeholder="Izoh (ixtiyoriy)"
                className="h-14 w-full rounded-2xl bg-surface px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/30"
              />

              <div className="space-y-1.5 rounded-[22px] bg-surface p-4 text-[15px]">
                <div className="flex justify-between text-ink">
                  <span>Mahsulotlar ({count} ta)</span>
                  <span className="font-data">{fmt(subtotal)}</span>
                </div>
                {method === 'post' && (
                  <div className="flex justify-between text-ink">
                    <span>Pochta</span>
                    <span className="font-data">{quoting ? '…' : fee ? fmt(fee) : postQuote ? 'Pochtada' : 'Tanlang'}</span>
                  </div>
                )}
                {method === 'delivery' && (
                  <div className="flex justify-between text-ink">
                    <span>Yetkazish</span>
                    <span className="font-data">{fee ? fmt(fee) : geo && geoOk ? 'Taksi narxida' : 'Joyni tasdiqlang'}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-ink/[0.06] pt-2 text-[17px] font-bold text-ink">
                  <span>Jami</span>
                  <span className="font-data">{fmt(total)} so&apos;m</span>
                </div>
              </div>
            </>
          )}

          {step === 'pay' && (
            <>
              <div className="space-y-3 rounded-[22px] bg-surface p-4">
                <p className="text-[15px] text-ink">
                  1. <b>{fmt(total)} so&apos;m</b> ni quyidagi kartaga o&apos;tkazing (Click, Payme yoki bank ilovasi orqali).
                </p>
                <button
                  type="button"
                  onClick={() => copy(cfg.card.replace(/\s/g, ''), 'card')}
                  className="flex w-full items-center gap-3 rounded-2xl bg-rose/[0.08] p-4 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-data text-[20px] font-bold tracking-wider text-ink">{cfg.card}</span>
                    {cfg.cardName && <span className="block text-[13px] text-warm-gray">{cfg.cardName}</span>}
                  </span>
                  <span className="flex items-center gap-1 text-[13px] font-semibold text-rose">
                    {copied === 'card' ? <Check size={16} /> : <Copy size={16} />}
                    {copied === 'card' ? 'Nusxalandi' : 'Nusxa'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => copy(String(Math.round(total)), 'sum')}
                  className="flex w-full items-center justify-between rounded-2xl bg-ink/[0.04] px-4 py-3 text-left"
                >
                  <span className="text-[14px] text-warm-gray">Summa</span>
                  <span className="flex items-center gap-2 font-data text-[17px] font-bold text-ink">
                    {fmt(total)} so&apos;m {copied === 'sum' ? <Check size={16} className="text-rose" /> : <Copy size={16} className="text-rose" />}
                  </span>
                </button>
                <p className="text-[15px] text-ink">2. To&apos;lov chekining skrinshotini yuklang.</p>
                <div className="grid grid-cols-3 gap-2">
                  {receipts.map((src, i) => (
                    <div key={i} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-ink/[0.04] ring-1 ring-ink/[0.06]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Chek ${i + 1}`} className="pointer-events-none h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setReceipts((r) => r.filter((_, j) => j !== i))}
                        aria-label="Chekni o'chirish"
                        className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white active:scale-90"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                  {receipts.length < 3 && (
                    <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-rose/30 bg-rose/[0.04] text-center text-[13px] font-semibold text-rose">
                      <Camera size={24} />
                      {receipts.length ? 'Yana surat' : 'Chek surati'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f)
                            shrink(f)
                              .then((d) => setReceipts((r) => [...r, d].slice(0, 3)))
                              .catch(() => setErr("Suratni o'qib bo'lmadi"));
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                {receipts.length > 0 && <p className="px-1 text-[12px] text-warm-gray">3 tagacha surat yuklash mumkin. O&apos;chirish uchun suratdagi 🗑 belgisini bosing.</p>}
              </div>
              <p className="px-1 text-[13px] leading-snug text-warm-gray">
                Do&apos;kon to&apos;lovni tekshirib buyurtmani tasdiqlaydi. Holati shu botga xabar bo&apos;lib keladi.
              </p>
            </>
          )}

          {step === 'done' && (
            <div className="flex flex-col items-center rounded-[26px] bg-surface px-6 py-10 text-center">
              <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose text-white">
                <Check size={32} />
              </span>
              <p className="text-[22px] font-bold text-ink">Buyurtma #{number} yuborildi</p>
              <p className="mt-2 text-[15px] leading-snug text-warm-gray">
                {storeName} buyurtmani tekshirib tasdiqlaydi. Holati haqida botga xabar keladi.
              </p>
            </div>
          )}

          {err && <p className="rounded-2xl bg-danger/[0.08] p-3 text-center text-[14px] text-danger">{err}</p>}
        </div>
      </div>

      {pick === 'region' && (
        <PickSheet
          title="Viloyatni tanlang"
          items={UZ_REGIONS.map((r) => r.name)}
          value={region}
          onClose={() => setPick(null)}
          onPick={(v) => {
            if (v !== region) setDistrict('');
            setRegion(v);
            setPick('district');
          }}
        />
      )}
      {pick === 'district' && (
        <PickSheet
          title={region}
          items={regionDistricts.map((d) => d[1])}
          value={district}
          onClose={() => setPick(null)}
          onPick={(v) => {
            setDistrict(v);
            setPick(null);
          }}
        />
      )}

      {picking && (
        <GeoSheet
          value={geo}
          onClose={() => setPicking(false)}
          onDone={(g) => {
            setGeo(g);
            setGeoOk(true);
            setPicking(false);
          }}
        />
      )}

      <div className="fixed inset-x-0 bottom-0 bg-surface/95 px-4 pt-3 backdrop-blur" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}>
        <div className="mx-auto max-w-md">
          {step === 'cart' && (
            <button
              type="button"
              disabled={!cart.length}
              onClick={() => {
                setErr('');
                setStep('details');
              }}
              className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
            >
              Buyurtmani rasmiylashtirish · {fmt(subtotal)} so&apos;m
            </button>
          )}
          {step === 'details' && (
            <button
              type="button"
              disabled={!canNext || sending}
              onClick={() => {
                setErr('');
                if (pay === 'cash') void submit();
                else setStep('pay');
              }}
              className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
            >
              {pay === 'cash' ? (sending ? 'Yuborilmoqda…' : `Buyurtma berish · ${fmt(total)} so'm`) : `To'lovga o'tish · ${fmt(total)} so'm`}
            </button>
          )}
          {step === 'pay' && (
            <button
              type="button"
              disabled={!receipt || sending}
              onClick={submit}
              className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
            >
              {sending ? 'Yuborilmoqda…' : receipt ? 'Buyurtma berish' : 'Avval chekni yuklang'}
            </button>
          )}
          {step === 'done' && (
            <button type="button" onClick={onClose} className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white">
              Tayyor
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Mijoz kabineti: bot buyurtmalari qisqacha (to'liq — /c/orders sahifasida). */
export function MyShopOrders({ initData }: { initData: () => string }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof tgMyShopOrdersAction>> | null>(null);
  useEffect(() => {
    // Eski havola (/c?tab=orders) — yangi sahifaga
    if (new URLSearchParams(window.location.search).get('tab') === 'orders') {
      window.location.replace('/c/orders');
      return;
    }
    tgMyShopOrdersAction(initData())
      .then(setRows)
      .catch(() => setRows([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!rows?.length) return null;
  const active = rows.filter((o) => ['new', 'accepted', 'ready', 'shipped'].includes(o.status)).length;
  return (
    <a href="/c/orders" className="flex items-center gap-3 rounded-[22px] bg-surface px-4 py-3.5 active:bg-ink/[0.03]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose/[0.1] text-rose">
        <Package size={19} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold text-ink">Buyurtmalarim</span>
        <span className="block text-[13px] text-warm-gray">{active ? `${active} ta faol buyurtma` : `${rows.length} ta buyurtma`}</span>
      </span>
      {active > 0 && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-rose px-2 text-[13px] font-bold text-white">{active}</span>}
      <ChevronRight size={18} className="shrink-0 text-ink/30" />
    </a>
  );
}
