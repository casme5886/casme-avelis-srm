'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ChevronLeft, ChevronRight, Clock, ImageOff, LayoutGrid, Map as MapIcon, MapPin, Phone, Search, Store } from 'lucide-react';

const StoresMap = dynamic(() => import('@/components/maps/leaflet-map').then((m) => m.StoresMap), { ssr: false });
import { tgStoreCatalogAction, tgStoresAction, type PublicProduct, type PublicStore } from '@/lib/actions/telegram-webapp';
import { openNow } from '@/lib/store-page/schedule';
import { AddressRow } from '@/components/maps/open-in-maps';

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

function Logo({ src, size = 56 }: { src: string | null; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-rose/[0.08] text-rose" style={{ width: size, height: size }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full bg-white object-cover" />
      ) : (
        <Store size={size * 0.42} />
      )}
    </span>
  );
}

/** "Merko do'konlari": ro'yxat → do'kon sahifasi (ma'lumot + mavjud mahsulotlar). */
export function StoresTab({ initData }: { initData: () => string }) {
  const [stores, setStores] = useState<PublicStore[] | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    tgStoresAction(initData()).then((r) => setStores(r.stores));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (open) return <StoreView slug={open} initData={initData} onBack={() => setOpen(null)} />;

  const list = (stores ?? []).filter(
    (s) => !q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()) || (s.address ?? '').toLowerCase().includes(q.trim().toLowerCase())
  );
  const points = list
    .filter((s) => s.lat != null && s.lng != null)
    .map((s) => ({ id: s.slug, lat: s.lat as number, lng: s.lng as number, title: s.name, subtitle: s.address, logo: s.logo }));

  const openStore = (slug: string) => {
    setOpen(slug);
    window.scrollTo(0, 0);
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Do'kon nomi yoki manzil"
            className="h-12 w-full rounded-2xl bg-surface pl-11 pr-4 text-[16px] text-ink outline-none placeholder:text-warm-gray"
          />
        </div>
        <button
          type="button"
          onClick={() => setMapMode((m) => !m)}
          className={`flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-[15px] font-semibold ${mapMode ? 'bg-rose text-white' : 'bg-surface text-rose'}`}
        >
          {mapMode ? <LayoutGrid size={18} /> : <MapIcon size={18} />}
          {mapMode ? "Ro'yxat" : 'Xaritada'}
        </button>
      </div>

      {!stores && <p className="pt-10 text-center text-warm-gray">Yuklanmoqda…</p>}
      {stores && list.length === 0 && <p className="rounded-[22px] bg-surface p-6 text-center text-warm-gray">Do&apos;kon topilmadi</p>}

      {mapMode && stores && (
        <>
          <div className="relative">
            <StoresMap points={points} onSelect={setPicked} onBackground={() => setPicked(null)} className="h-[62vh] w-full" />
            {(() => {
              const st = picked ? list.find((x) => x.slug === picked) : null;
              if (!st) return null;
              return (
                <button
                  key={st.slug}
                  type="button"
                  onClick={() => openStore(st.slug)}
                  className="absolute inset-x-3 bottom-3 z-[500] flex items-center gap-3 rounded-[22px] bg-surface p-3 text-left shadow-[0_10px_30px_rgba(15,23,42,0.25)] active:scale-[0.99]"
                  style={{ animation: 'slide-up .2s cubic-bezier(.16,1,.3,1)' }}
                >
                  <Logo src={st.logo} size={60} />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-[17px] font-bold text-ink">{st.name}</span>
                    {st.address && (
                      <span className="flex items-center gap-1 truncate text-[13px] text-warm-gray">
                        <MapPin size={13} className="shrink-0" /> <span className="truncate">{st.address}</span>
                      </span>
                    )}
                    {st.schedule ? (
                      <OpenBadge schedule={st.schedule} />
                    ) : (
                      st.hours && (
                        <span className="flex items-center gap-1 truncate text-[13px] text-sage">
                          <Clock size={13} className="shrink-0" /> <span className="truncate">{st.hours}</span>
                        </span>
                      )
                    )}
                  </span>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose text-white">
                    <ChevronRight size={20} />
                  </span>
                </button>
              );
            })()}
          </div>
          {list.length > points.length && (
            <p className="px-1 text-[13px] text-warm-gray">
              {list.length - points.length} ta do&apos;kon hali xaritada joyini belgilamagan.
            </p>
          )}
        </>
      )}

      {!mapMode && list.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {list.map((s) => (
            <button
              key={s.slug}
              type="button"
              onClick={() => openStore(s.slug)}
              className="overflow-hidden rounded-[22px] bg-surface text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] active:scale-[0.98]"
            >
              <div className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-rose/[0.10] to-rose/[0.03]">
                {s.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.logo} alt={s.name} className="h-full w-full bg-white object-cover" />
                ) : (
                  <span className="text-[40px] font-bold uppercase tracking-tight text-rose/70">{initials(s.name)}</span>
                )}
              </div>
              <div className="space-y-0.5 p-3">
                <p className="truncate text-[16px] font-bold text-ink">{s.name}</p>
                {s.address && (
                  <p className="flex items-center gap-1 truncate text-[12px] text-warm-gray">
                    <MapPin size={12} className="shrink-0" /> <span className="truncate">{s.address}</span>
                  </p>
                )}
                {s.schedule ? (
                  <OpenBadge schedule={s.schedule} />
                ) : (
                  s.hours && (
                    <p className="flex items-center gap-1 truncate text-[12px] text-sage">
                      <Clock size={12} className="shrink-0" /> <span className="truncate">{s.hours}</span>
                    </p>
                  )
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function OpenBadge({ schedule, big }: { schedule: NonNullable<PublicStore['schedule']>; big?: boolean }) {
  const st = openNow(schedule);
  return (
    <span className={`flex items-center gap-1.5 truncate ${big ? 'text-[15px] font-semibold' : 'text-[12px] font-medium'} ${st.open ? 'text-sage' : 'text-danger'}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${st.open ? 'bg-sage' : 'bg-danger'}`} />
      <span className="truncate">
        {st.open ? 'Ochiq' : 'Yopiq'} · {st.note}
      </span>
    </span>
  );
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('') || '?'
  );
}

function StoreView({ slug, initData, onBack }: { slug: string; initData: () => string; onBack: () => void }) {
  const [store, setStore] = useState<PublicStore | null>(null);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [photo, setPhoto] = useState<PublicProduct | null>(null);
  const reqId = useRef(0);

  async function load(reset: boolean, query = q) {
    const id = ++reqId.current;
    setLoading(true);
    const r = await tgStoreCatalogAction(initData(), slug, query, reset ? 0 : products.length);
    if (id !== reqId.current) return;
    if (r.store) setStore(r.store);
    setProducts((p) => (reset ? r.products : [...p, ...r.products]));
    setHasMore(r.hasMore);
    setLoading(false);
  }

  useEffect(() => {
    void load(true, '');
    const wa = (window as any).Telegram?.WebApp;
    wa?.BackButton?.show?.();
    wa?.BackButton?.onClick?.(onBack);
    return () => {
      wa?.BackButton?.offClick?.(onBack);
      wa?.BackButton?.hide?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    const tmr = setTimeout(() => void load(true, q), 350);
    return () => clearTimeout(tmr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const tel = store?.phone ? `tel:+${store.phone.replace(/\D/g, '')}` : null;

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-[16px] font-medium text-rose">
        <ChevronLeft size={22} /> Do&apos;konlar
      </button>

      <div className="rounded-[22px] bg-surface p-4">
        <div className="flex items-center gap-3">
          <Logo src={store?.logo ?? null} size={64} />
          <p className="min-w-0 flex-1 text-[22px] font-bold leading-tight text-ink">{store?.name ?? '…'}</p>
        </div>
        <div className="mt-3 space-y-2">
          {(store?.address || store?.lat != null) && store && (
            <AddressRow
              target={{ lat: store.lat, lng: store.lng, name: store.name, address: store.address }}
              className="rounded-2xl bg-ink/[0.04] px-4 py-3 text-[15px] text-ink"
            />
          )}
          {tel && (
            <a href={tel} className="flex items-center gap-3 rounded-2xl bg-ink/[0.04] px-4 py-3 font-data text-[15px] text-ink">
              <Phone size={19} className="shrink-0 text-rose" />
              <span className="flex-1">{store?.phone}</span>
            </a>
          )}
          {store?.hours && (
            <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.04] px-4 py-3 text-[15px] text-ink">
              <Clock size={19} className="mt-0.5 shrink-0 text-rose" />
              <span className="flex-1">
                {store.schedule && <OpenBadge schedule={store.schedule} big />}
                <span className="block">{store.hours}</span>
              </span>
            </div>
          )}
        </div>
      </div>


      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Mahsulot qidirish"
          className="h-12 w-full rounded-2xl bg-surface pl-11 pr-4 text-[16px] text-ink outline-none placeholder:text-warm-gray"
        />
      </div>

      {products.length === 0 && !loading && <p className="rounded-[22px] bg-surface p-6 text-center text-warm-gray">Mahsulot topilmadi</p>}

      <div className="grid grid-cols-2 gap-2.5">
        {products.map((p) => (
          <button key={p.id} type="button" onClick={() => p.image && setPhoto(p)} className="overflow-hidden rounded-[20px] bg-surface text-left">
            <div className="aspect-square w-full bg-ink/[0.04]">
              {p.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-warm-gray">
                  <ImageOff size={26} />
                </div>
              )}
            </div>
            <div className="p-3">
              <p className="line-clamp-2 min-h-[2.5rem] text-[14px] font-medium leading-snug text-ink">{p.name}</p>
              <p className="mt-1 text-[16px] font-bold text-rose">{fmt(p.price)} so&apos;m</p>
            </div>
          </button>
        ))}
      </div>

      {loading && <p className="py-4 text-center text-warm-gray">Yuklanmoqda…</p>}
      {hasMore && !loading && (
        <button type="button" onClick={() => load(false)} className="h-12 w-full rounded-2xl bg-surface text-[16px] font-semibold text-rose">
          Yana ko&apos;rsatish
        </button>
      )}

      {photo && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 p-6" onClick={() => setPhoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.image!} alt={photo.name} className="max-h-[65vh] w-full max-w-md rounded-[28px] object-contain" />
          <p className="mt-4 text-center text-[18px] font-semibold text-white">{photo.name}</p>
          <p className="text-[17px] font-bold text-white/90">{fmt(photo.price)} so&apos;m</p>
        </div>
      )}
    </div>
  );
}
