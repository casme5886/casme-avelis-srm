'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ChevronLeft, ChevronRight, Clock, ImageOff, LayoutGrid, Map as MapIcon, MapPin, Navigation, Phone, Search, Share2, SlidersHorizontal, Store, X, Filter } from 'lucide-react';

const StoresMap = dynamic(() => import('@/components/maps/leaflet-map').then((m) => m.StoresMap), { ssr: false });
import { tgStoreCatalogAction, tgStoresAction, type PublicProduct, type PublicStore } from '@/lib/actions/telegram-webapp';
import { openNow } from '@/lib/store-page/schedule';
import { OpenInMapsSheet } from '@/components/maps/open-in-maps';
import { BrandIcon, linkHandle } from '@/components/store/brand-icon';
import { STORE_PLATFORMS } from '@/lib/store-page/platforms';
import { STORE_CATEGORIES, storeCategory } from '@/lib/store-page/categories';
import { createPortal } from 'react-dom';
import { matchesQuery } from '@/lib/search';
import { QtyControl, ShopCheckout, type CartLine, type ShopCfg } from '@/components/tg/shop-checkout';
import { ShoppingCart } from 'lucide-react';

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
export function StoresTab({ initData, initialOpen }: { initData: () => string; initialOpen?: string | null }) {
  const [stores, setStores] = useState<PublicStore[] | null>(null);
  // Mijozning do'konlari (bazasida bor yoki sahifasidan kelgan). Bo'sh bo'lsa — barcha do'konlar.
  const [mine, setMine] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(initialOpen ?? null);
  const [mapMode, setMapMode] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [catSheet, setCatSheet] = useState(false);
  const [autoCart, setAutoCart] = useState(!!initialOpen);
  const [cartsOpen, setCartsOpen] = useState(false);
  const [carts, setCarts] = useState<{ slug: string; count: number; sum: number; images: string[] }[]>([]);

  useEffect(() => {
    tgStoresAction(initData()).then((r) => {
      setStores(r.stores);
      setMine(r.mine ?? []);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Barcha do'konlardagi savatlar (har do'konniki alohida saqlanadi)
  useEffect(() => {
    if (open) return;
    try {
      const list: { slug: string; count: number; sum: number; images: string[] }[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) ?? '';
        if (!k.startsWith('merko-cart:')) continue;
        const lines = JSON.parse(localStorage.getItem(k) ?? '[]') as CartLine[];
        if (!Array.isArray(lines) || !lines.length) continue;
        list.push({
          slug: k.slice('merko-cart:'.length),
          count: lines.reduce((a, l) => a + (Number(l.qty) || 0), 0),
          sum: lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.p?.price) || 0), 0),
          images: lines.map((l) => l.p?.image).filter(Boolean).slice(0, 3) as string[],
        });
      }
      setCarts(list);
    } catch {
      setCarts([]);
    }
  }, [open]);

  if (open)
    return (
      <StoreView
        slug={open}
        initData={initData}
        autoCart={autoCart}
        onBack={() => {
          setOpen(null);
          setAutoCart(false);
        }}
      />
    );

  const cartTotal = carts.reduce((a, c) => a + c.count, 0);
  const cartSumAll = carts.reduce((a, c) => a + c.sum, 0);

  const scoped = mine.length > 0 && !showAll && !q.trim();
  const list = (stores ?? []).filter((s) => !scoped || mine.includes(s.slug)).filter((s) => !cat || s.category === cat).filter(
    (s) => !q.trim() || matchesQuery(q, s.name, s.address)
  );
  const points = list
    .filter((s) => s.lat != null && s.lng != null)
    .map((s) => ({ id: s.slug, lat: s.lat as number, lng: s.lng as number, title: s.name, subtitle: s.address, logo: s.logo }));

  const openStore = (slug: string) => {
    setPicked(null);
    setOpen(slug);
    window.scrollTo(0, 0);
  };

  return (
    <div className="space-y-3">
      {cartTotal > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end px-4" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}>
          <button
            type="button"
            onClick={() => (carts.length === 1 ? (setAutoCart(true), openStore(carts[0].slug)) : setCartsOpen(true))}
            className="pointer-events-auto flex h-14 items-center gap-2.5 rounded-full bg-rose pl-4 pr-5 text-white shadow-[0_10px_30px_-8px_rgba(71,69,219,0.6)] active:scale-95"
          >
            <span className="relative">
              <ShoppingCart size={22} />
              <span className="absolute -right-2.5 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-rose">{cartTotal}</span>
            </span>
            <span className="font-data text-[15px] font-bold">{fmt(cartSumAll)}</span>
          </button>
        </div>
      )}
      {cartsOpen && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40" onClick={() => setCartsOpen(false)}>
          <div
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-porcelain p-4"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="px-1 pb-3 text-[20px] font-bold text-ink">Savatlarim</p>
            <div className="space-y-3">
              {carts.map((c) => {
                const st = (stores ?? []).find((x) => x.slug === c.slug);
                return (
                  <div key={c.slug} className="rounded-[24px] bg-surface p-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-ink/[0.04] text-rose">
                        {st?.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={st.logo} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Store size={22} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[17px] font-bold text-ink">{st?.name ?? c.slug}</span>
                        <span className="block text-[13px] text-warm-gray">{c.count} ta mahsulot</span>
                      </span>
                      <span className="font-data text-[16px] font-bold text-ink">{fmt(c.sum)}</span>
                    </div>
                    {c.images.length > 0 && (
                      <div className="mt-3 flex gap-2">
                        {c.images.map((src, i) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={i} src={src} alt="" className="h-14 w-14 rounded-xl object-cover" />
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCartsOpen(false);
                        setAutoCart(true);
                        openStore(c.slug);
                      }}
                      className="mt-3 h-12 w-full rounded-2xl bg-rose text-[15px] font-semibold text-white"
                    >
                      Rasmiylashtirish · {fmt(c.sum)} so&apos;m
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setCatSheet(true)}
          aria-label="Filtr"
          className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${cat ? 'bg-rose text-white' : 'bg-surface text-rose'}`}
        >
          <SlidersHorizontal size={20} />
          {cat && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-porcelain bg-amber" />}
        </button>
        <div className="relative min-w-0 flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Do'kon yoki manzil"
            enterKeyHint="done"
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className="h-12 w-full rounded-2xl bg-surface pl-11 pr-4 text-[16px] text-ink outline-none placeholder:text-warm-gray"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setPicked(null);
            setMapMode((m) => !m);
          }}
          className={`flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-[15px] font-semibold ${mapMode ? 'bg-rose text-white' : 'bg-surface text-rose'}`}
        >
          {mapMode ? <LayoutGrid size={18} /> : <MapIcon size={18} />}
          {mapMode ? "Ro'yxat" : 'Xaritada'}
        </button>
      </div>

      {mine.length > 0 && !q.trim() && (
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-ink/[0.06] p-1">
          <button
            type="button"
            onClick={() => setShowAll(false)}
            className={`h-10 rounded-xl text-[14px] font-semibold ${!showAll ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
          >
            Mening do&apos;konlarim · {mine.length}
          </button>
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className={`h-10 rounded-xl text-[14px] font-semibold ${showAll ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
          >
            Barcha do&apos;konlar
          </button>
        </div>
      )}

      {cat && (
        <div className="flex">
          <button
            type="button"
            onClick={() => setCat(null)}
            className="flex h-9 items-center gap-1.5 rounded-full bg-rose/[0.1] pl-3 pr-2 text-[14px] font-semibold text-rose"
          >
            {storeCategory(cat)?.emoji} {storeCategory(cat)?.uz}
            <X size={16} />
          </button>
        </div>
      )}

      {catSheet &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40" onClick={() => setCatSheet(false)}>
            <div
              className="w-full max-w-lg rounded-t-[28px] bg-surface px-4 pt-2.5"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)', animation: 'sheet-up .25s cubic-bezier(.16,1,.3,1)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink/15" />
              <p className="mb-3 px-1 text-[20px] font-bold text-ink">Do&apos;kon turi</p>
              <div className="grid grid-cols-2 gap-2">
                {[{ id: null as string | null, emoji: '✨', uz: 'Hammasi' }, ...STORE_CATEGORIES].map((c) => {
                  const n = (stores ?? []).filter((s) => !c.id || s.category === c.id).length;
                  const active = cat === c.id;
                  return (
                    <button
                      key={c.id ?? 'all'}
                      type="button"
                      disabled={!n && !!c.id}
                      onClick={() => {
                        setCat(c.id);
                        setPicked(null);
                        setCatSheet(false);
                      }}
                      className={`flex h-14 items-center gap-2.5 rounded-2xl border-2 px-3 text-left transition-colors disabled:opacity-35 ${
                        active ? 'border-rose bg-rose/[0.08]' : 'border-transparent bg-ink/[0.04]'
                      }`}
                    >
                      <span className="text-[22px]">{c.emoji}</span>
                      <span className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${active ? 'text-rose' : 'text-ink'}`}>{c.uz}</span>
                      <span className="text-[13px] text-warm-gray">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}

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
                {storeCategory(s.category) && (
                  <p className="truncate text-[12px] font-medium text-rose">
                    {storeCategory(s.category)!.emoji} {storeCategory(s.category)!.uz}
                  </p>
                )}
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

/** Mahsulot filtri: kategoriya va brend (do'konda bor bo'lganlari, soni bilan). */
function FilterSheet({
  facets,
  value,
  onClose,
  onApply,
}: {
  facets: { categories: { name: string; n: number }[]; brands: { name: string; n: number }[] };
  value: { category: string | null; brand: string | null };
  onClose: () => void;
  onApply: (v: { category: string | null; brand: string | null }) => void;
}) {
  const [v, setV] = useState(value);
  const [tab, setTab] = useState<'category' | 'brand'>(facets.categories.length ? 'category' : 'brand');
  const list = tab === 'category' ? facets.categories : facets.brands;
  const cur = v[tab];
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-[28px] bg-surface pt-4"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pb-3">
          <p className="text-[20px] font-bold text-ink">Filtr</p>
          <button type="button" onClick={() => setV({ category: null, brand: null })} className="text-[15px] font-semibold text-rose">
            Tozalash
          </button>
        </div>
        <div className="mx-5 grid grid-cols-2 gap-1 rounded-2xl bg-ink/[0.06] p-1">
          {(
            [
              ['category', 'Kategoriya', facets.categories.length, v.category],
              ['brand', 'Brend', facets.brands.length, v.brand],
            ] as const
          ).map(([k, label, n, sel]) => (
            <button
              key={k}
              type="button"
              disabled={!n}
              onClick={() => setTab(k)}
              className={`h-10 rounded-xl text-[14px] font-semibold disabled:opacity-40 ${tab === k ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
            >
              {label}
              {sel ? ' · 1' : ''}
            </button>
          ))}
        </div>
        <div className="mt-3 flex-1 overflow-y-auto px-3">
          <button
            type="button"
            onClick={() => setV((x) => ({ ...x, [tab]: null }))}
            className={`flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-[16px] ${!cur ? 'font-semibold text-rose' : 'text-ink'}`}
          >
            <span className="flex-1">Barchasi</span>
            {!cur && <span className="text-rose">✓</span>}
          </button>
          {list.map((it) => (
            <button
              key={it.name}
              type="button"
              onClick={() => setV((x) => ({ ...x, [tab]: it.name }))}
              className={`flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-[16px] ${cur === it.name ? 'bg-rose/[0.08] font-semibold text-rose' : 'text-ink'}`}
            >
              <span className="min-w-0 flex-1 truncate">{it.name}</span>
              <span className="text-[13px] text-warm-gray">{it.n}</span>
              {cur === it.name && <span className="text-rose">✓</span>}
            </button>
          ))}
        </div>
        <div className="px-5 pt-3">
          <button type="button" onClick={() => onApply(v)} className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white">
            Ko&apos;rsatish
          </button>
        </div>
      </div>
    </div>
  );
}

function StoreView({ slug, initData, onBack, autoCart }: { slug: string; initData: () => string; onBack: () => void; autoCart?: boolean }) {
  const [store, setStore] = useState<PublicStore | null>(null);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [photo, setPhoto] = useState<PublicProduct | null>(null);
  const [mapSheet, setMapSheet] = useState(false);
  const reqId = useRef(0);
  const [cfg, setCfg] = useState<ShopCfg | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [inStore, setInStore] = useState<PublicProduct | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [facets, setFacets] = useState<{ categories: { name: string; n: number }[]; brands: { name: string; n: number }[] } | null>(null);
  const [filter, setFilter] = useState<{ category: string | null; brand: string | null }>({ category: null, brand: null });
  const [filterOpen, setFilterOpen] = useState(false);
  const filterCount = (filter.category ? 1 : 0) + (filter.brand ? 1 : 0);
  const cartKey = `merko-cart:${slug}`;
  const [cart, setCart] = useState<CartLine[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(`merko-cart:${slug}`) ?? '[]');
      return Array.isArray(raw) ? raw.filter((l: CartLine) => l?.p?.id && l.qty > 0 && l.p.price > 0 && !l.p.offline) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      if (cart.length) localStorage.setItem(cartKey, JSON.stringify(cart));
      else localStorage.removeItem(cartKey);
    } catch {}
  }, [cart, cartKey]);
  const setQty = (p: PublicProduct, q: number) =>
    setCart((c) => {
      const max = Math.floor(p.qty);
      const n = Math.max(0, Math.min(q, max));
      const rest = c.filter((l) => l.p.id !== p.id);
      if (n <= 0) return rest;
      const i = c.findIndex((l) => l.p.id === p.id);
      const line = { p, qty: n };
      if (i < 0) return [...c, line];
      const next = [...c];
      next[i] = line;
      return next;
    });
  const cartCount = cart.reduce((s, l) => s + l.qty, 0);
  const cartSum = cart.reduce((s, l) => s + l.p.price * l.qty, 0);

  async function load(reset: boolean, query = q, f = filter) {
    const id = ++reqId.current;
    setLoading(true);
    const r = await tgStoreCatalogAction(initData(), slug, query, reset ? 0 : products.length, f);
    if ('facets' in r && r.facets && !facets) setFacets(r.facets);
    if (id !== reqId.current) return;
    if (r.store) setStore(r.store);
    if ('orders' in r && r.orders !== undefined) {
      setCfg((r.orders as ShopCfg | null) ?? null);
      // «Savatlarim»dan kelgan bo'lsa — savat darhol ochiladi
      if (autoCart && r.orders) setCheckout(true);
    }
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
    const tmr = setTimeout(() => void load(true, q, filter), 350);
    return () => clearTimeout(tmr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, filter]);

  const digits = store?.phone ? store.phone.replace(/\D/g, '') : '';
  const prettyPhone = digits.length === 12 ? `+${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}` : store?.phone ?? '';
  const call = () => {
    if (!digits) return;
    const url = `${window.location.origin}/call?p=${digits}`;
    const wa = (window as any).Telegram?.WebApp;
    if (wa?.openLink && wa.initData) wa.openLink(url);
    else window.location.href = `tel:+${digits}`;
  };
  const share = () => {
    if (!store) return;
    const url = `${window.location.origin}/s/${store.slug}${store.key ? `?k=${store.key}` : ''}`;
    const wa = (window as any).Telegram?.WebApp;
    const tg = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(store.name)}`;
    if (wa?.openTelegramLink && wa.initData) wa.openTelegramLink(tg);
    else if (navigator.share) void navigator.share({ title: store.name, url }).catch(() => {});
    else window.open(tg, '_blank');
  };
  const hasGeo = !!store && (store.lat != null || !!store.address);
  const socials = (store?.links ?? []).filter((l) => l.platform !== 'location' && !(l.platform === 'phone' && digits));
  const openUrl = (url: string) => {
    const wa = (window as any).Telegram?.WebApp;
    if (url.startsWith('tel:')) {
      const p = url.replace(/\D/g, '');
      if (wa?.openLink && wa.initData) wa.openLink(`${window.location.origin}/call?p=${p}`);
      else window.location.href = url;
    } else if (/^https:\/\/t\.me\//.test(url) && wa?.openTelegramLink && wa.initData) wa.openTelegramLink(url);
    else if (wa?.openLink && wa.initData) wa.openLink(url);
    else window.open(url, '_blank', 'noopener');
  };

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-[16px] font-medium text-rose">
        <ChevronLeft size={22} /> Do&apos;konlar
      </button>

      <div className="overflow-hidden rounded-[26px] bg-surface">
        <div className="flex items-center gap-4 p-4 pb-3">
          <span className="overflow-hidden rounded-[20px] shadow-[0_4px_14px_rgba(15,23,42,0.10)] ring-1 ring-black/5">
            <Logo src={store?.logo ?? null} size={76} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[24px] font-bold leading-tight text-ink">{store?.name ?? '…'}</p>
            {store?.schedule ? (
              <div className="mt-1">
                <OpenBadge schedule={store.schedule} />
              </div>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 px-4 pb-4">
          {[
            { key: 'call', icon: Phone, label: "Qo'ng'iroq", on: call, ok: !!digits },
            { key: 'map', icon: Navigation, label: "Yo'l", on: () => setMapSheet(true), ok: hasGeo },
            { key: 'share', icon: Share2, label: 'Ulashish', on: share, ok: !!store },
          ].map(({ key, icon: Icon, label, on, ok }) => (
            <button
              key={key}
              type="button"
              disabled={!ok}
              onClick={on}
              className="flex h-[68px] flex-col items-center justify-center gap-1 rounded-2xl bg-rose/[0.08] text-rose transition-transform active:scale-95 disabled:opacity-35"
            >
              <Icon size={21} strokeWidth={2.2} />
              <span className="text-[13px] font-semibold">{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setInfoOpen((v) => !v)}
          className="flex w-full items-center justify-between border-t border-ink/[0.06] px-4 py-3 text-left text-[15px] font-semibold text-ink active:bg-ink/[0.03]"
          aria-expanded={infoOpen}
        >
          Do&apos;kon ma&apos;lumotlari
          <ChevronRight size={18} className={`text-ink/30 transition-transform ${infoOpen ? 'rotate-90' : ''}`} />
        </button>
        <div className={`border-t border-ink/[0.06] ${infoOpen ? '' : 'hidden'}`}>
          {store && hasGeo && (
            <button type="button" onClick={() => setMapSheet(true)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-ink/[0.03]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70">
                <MapPin size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-warm-gray">Manzil</span>
                <span className="line-clamp-2 text-[15px] leading-snug text-ink">{store.address || "Xaritada ko'rish"}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink/25" />
            </button>
          )}
          {store?.hours && (
            <div className="flex items-center gap-3 border-t border-ink/[0.06] px-4 py-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70">
                <Clock size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-warm-gray">Ish vaqti</span>
                <span className="block text-[15px] text-ink">{store.hours}</span>
              </span>
            </div>
          )}
          {digits && (
            <button type="button" onClick={call} className="flex w-full items-center gap-3 border-t border-ink/[0.06] px-4 py-3.5 text-left active:bg-ink/[0.03]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70">
                <Phone size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-warm-gray">Telefon</span>
                <span className="block font-data text-[15px] text-rose">{prettyPhone}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink/25" />
            </button>
          )}
        </div>
      </div>

      {socials.length > 0 && (
        <div className={`grid gap-2.5 ${socials.length === 1 ? 'grid-cols-1' : socials.length === 2 ? 'grid-cols-2' : socials.length === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}>
          {socials.map((l, i) => {
            const name = l.label || STORE_PLATFORMS.find((p) => p.id === l.platform)?.name || 'Havola';
            return (
              <button
                key={i}
                type="button"
                onClick={() => openUrl(l.url)}
                aria-label={name}
                className="flex min-w-0 flex-col items-center gap-2 rounded-[22px] border border-black/[0.05] bg-surface px-2 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-transform active:scale-95"
              >
                <BrandIcon platform={l.platform} size={44} square />
                <span className="w-full truncate text-center text-[13px] font-semibold text-ink">{name}</span>
              </button>
            );
          })}
        </div>
      )}

      {mapSheet && store && (
        <OpenInMapsSheet target={{ lat: store.lat, lng: store.lng, name: store.name, address: store.address }} onClose={() => setMapSheet(false)} />
      )}

      <div className="sticky top-0 z-20 -mx-4 bg-porcelain/85 px-4 pb-2 pt-2 backdrop-blur-xl">
        <div className="mb-2 flex items-end justify-between px-1">
          <p className="text-[20px] font-bold text-ink">Mahsulotlar</p>
          {loading && <span className="mb-1 h-4 w-4 animate-spin rounded-full border-2 border-rose/25 border-t-rose" />}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            (document.activeElement as HTMLElement | null)?.blur();
          }}
        >
        <label className="group flex h-[52px] items-center gap-2.5 rounded-full bg-surface pl-4 pr-1.5 shadow-[0_2px_12px_rgba(15,23,42,0.06)] ring-1 ring-ink/[0.06] transition-shadow focus-within:shadow-[0_4px_18px_rgba(71,69,219,0.18)] focus-within:ring-2 focus-within:ring-rose/40">
          <Search size={20} className="shrink-0 text-warm-gray transition-colors group-focus-within:text-rose" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`${store?.name ?? "Do'kon"} mahsulotlari bo'yicha qidirish`}
            type="search"
            enterKeyHint="done"
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-warm-gray/80"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              aria-label="clear"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-ink/60 active:scale-90"
            >
              <X size={17} />
            </button>
          )}
          {facets && (facets.categories.length > 0 || facets.brands.length > 0) && (
            <>
              <span className="h-7 w-px shrink-0 bg-ink/10" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setFilterOpen(true)}
                aria-label="Filtr"
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-90 ${filterCount ? 'bg-rose text-white' : 'text-rose'}`}
              >
                <Filter size={20} fill="currentColor" />
                {filterCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white ring-2 ring-surface">{filterCount}</span>
                )}
              </button>
            </>
          )}
        </label>
        </form>
        {filterCount > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                ['category', filter.category],
                ['brand', filter.brand],
              ] as const
            )
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter((f) => ({ ...f, [k]: null }))}
                  className="flex h-8 items-center gap-1.5 rounded-full bg-rose/[0.1] pl-3 pr-2 text-[13px] font-semibold text-rose"
                >
                  {v} <X size={14} />
                </button>
              ))}
          </div>
        )}
      </div>

      {filterOpen && facets && (
        <FilterSheet
          facets={facets}
          value={filter}
          onClose={() => setFilterOpen(false)}
          onApply={(v) => {
            setFilter(v);
            setFilterOpen(false);
          }}
        />
      )}

      {products.length === 0 && !loading && <div className="flex flex-col items-center rounded-[22px] bg-surface px-6 py-10 text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-rose/[0.08] text-rose">
            <Search size={24} />
          </span>
          <p className="text-[16px] font-semibold text-ink">{q ? `«${q}» topilmadi` : 'Mahsulot topilmadi'}</p>
          {q && <p className="mt-1 text-[14px] text-warm-gray">Boshqa so&apos;z bilan qidirib ko&apos;ring</p>}
        </div>}

      <div className="grid grid-cols-2 gap-2.5">
        {products.map((p) => (
          <div key={p.id} className="flex flex-col overflow-hidden rounded-[20px] bg-surface text-left">
            <button type="button" onClick={() => p.image && setPhoto(p)} className="aspect-square w-full bg-ink/[0.04]">
              {p.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-warm-gray">
                  <ImageOff size={26} />
                </div>
              )}
            </button>
            <div className="flex flex-1 flex-col p-3">
              <p className="line-clamp-2 min-h-[2.5rem] text-[14px] font-medium leading-snug text-ink">{p.name}</p>
              {p.price > 0 ? (
                <p className="mt-1 text-[16px] font-bold text-rose">{fmt(p.price)} so&apos;m</p>
              ) : (
                <p className="mt-1 text-[14px] font-semibold text-warm-gray">Narxi do&apos;konda</p>
              )}
              {cfg && (
                <div className="mt-auto pt-2.5">
                  {p.offline || !(p.price > 0) ? (
                    <button
                      type="button"
                      onClick={() => setInStore(p)}
                      className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ink/[0.06] text-[13px] font-semibold text-ink/70 active:scale-95"
                    >
                      <Store size={16} /> Faqat do&apos;konda
                    </button>
                  ) : (
                    <QtyControl line={cart.find((l) => l.p.id === p.id)} product={p} onChange={(q) => setQty(p, q)} />
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {loading && <p className="py-4 text-center text-warm-gray">Yuklanmoqda…</p>}
      {hasMore && !loading && (
        <button type="button" onClick={() => load(false)} className="h-12 w-full rounded-2xl bg-surface text-[16px] font-semibold text-rose">
          Yana ko&apos;rsatish
        </button>
      )}

      {cfg && cartCount > 0 && !checkout && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end px-4"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}
        >
          <button
            type="button"
            onClick={() => setCheckout(true)}
            aria-label={`Savat: ${cartCount} ta, ${fmt(cartSum)} so'm`}
            className="pointer-events-auto flex h-14 items-center gap-2.5 rounded-full bg-rose pl-4 pr-5 text-white shadow-[0_10px_30px_-8px_rgba(71,69,219,0.6)] active:scale-95"
          >
            <span className="relative">
              <ShoppingCart size={22} />
              <span className="absolute -right-2.5 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-rose">{cartCount}</span>
            </span>
            <span className="font-data text-[15px] font-bold">{fmt(cartSum)}</span>
          </button>
        </div>
      )}

      {inStore && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40" onClick={() => setInStore(null)}>
          <div
            className="w-full max-w-md space-y-3 rounded-t-[28px] bg-surface p-5"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose/[0.1] text-rose">
                <Store size={24} />
              </span>
              <div className="min-w-0">
                <p className="text-[18px] font-bold leading-snug text-ink">Faqat do&apos;konda sotiladi</p>
                <p className="mt-1 text-[15px] leading-snug text-warm-gray">
                  «{inStore.name}»ni onlayn buyurtma qilib bo&apos;lmaydi. Uni do&apos;konga borib sotib olishingiz mumkin.
                </p>
              </div>
            </div>
            {store?.address && (
              <p className="flex items-start gap-2 rounded-2xl bg-ink/[0.04] px-4 py-3 text-[14px] text-ink">
                <MapPin size={16} className="mt-0.5 shrink-0 text-rose" /> {store.address}
              </p>
            )}
            {digits ? (
              <a href={`tel:+${digits}`} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[16px] font-semibold text-white">
                <Phone size={19} /> {prettyPhone}
              </a>
            ) : null}
            <button type="button" onClick={() => setInStore(null)} className="h-12 w-full rounded-2xl bg-ink/[0.06] text-[15px] font-semibold text-ink">
              Tushunarli
            </button>
          </div>
        </div>
      )}

      {checkout && cfg && store && (
        <ShopCheckout
          slug={slug}
          storeName={store.name}
          cfg={cfg}
          cart={cart}
          setQty={(id, q) => {
            const line = cart.find((l) => l.p.id === id);
            if (line) setQty(line.p, q);
          }}
          clear={() => setCart([])}
          initData={initData}
          onClose={() => setCheckout(false)}
        />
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
