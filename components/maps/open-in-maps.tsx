'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Map as MapIcon, MapPin, MoreHorizontal, X } from 'lucide-react';

type Target = { lat: number | null; lng: number | null; name: string; address?: string | null };

type App = { id: string; name: string; img?: string; url: string; only?: 'ios' | 'android' };

function platform(): 'ios' | 'android' | 'other' {
  if (typeof navigator === 'undefined') return 'other';
  const tg = (window as any).Telegram?.WebApp?.platform as string | undefined;
  if (tg === 'ios') return 'ios';
  if (tg === 'android' || tg === 'android_x') return 'android';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'other';
}

function apps(t: Target): App[] {
  const has = t.lat != null && t.lng != null;
  const ll = has ? `${t.lat},${t.lng}` : '';
  const q = encodeURIComponent(t.address || t.name);
  const list: App[] = [
    {
      id: 'yandex',
      name: 'Yandex Maps',
      img: '/map-apps/yandex.webp',
      url: has ? `https://yandex.uz/maps/?pt=${t.lng},${t.lat}&z=17&l=map` : `https://yandex.uz/maps/?text=${q}`,
    },
    {
      id: 'google',
      name: 'Google Maps',
      img: '/map-apps/google.webp',
      url: has ? `https://www.google.com/maps/search/?api=1&query=${ll}` : `https://www.google.com/maps/search/?api=1&query=${q}`,
    },
    {
      id: '2gis',
      name: '2GIS',
      img: '/map-apps/twogis.webp',
      url: has ? `https://2gis.uz/geo/${t.lng},${t.lat}` : `https://2gis.uz/search/${q}`,
    },
    {
      id: 'apple',
      name: 'Apple Maps',
      img: '/map-apps/apple.webp',
      only: 'ios',
      url: has ? `https://maps.apple.com/?ll=${ll}&q=${encodeURIComponent(t.name)}` : `https://maps.apple.com/?q=${q}`,
    },
  ];
  if (has) {
    list.push({
      id: 'taxi',
      name: 'Yandex Go',
      img: '/map-apps/go.webp',
      url: `https://3.redirect.appmetrica.yandex.com/route?end-lat=${t.lat}&end-lon=${t.lng}&appmetrica_tracking_id=1178268795219780156`,
    });
    // Android: tizim oynasi — faqat telefonda o'rnatilgan xarita ilovalarini ko'rsatadi
    list.push({ id: 'system', name: 'Boshqa ilova', only: 'android', url: `geo:${ll}?q=${ll}(${encodeURIComponent(t.name)})` });
  }
  const p = platform();
  let out = list.filter((a) => !a.only || a.only === p);
  try {
    const last = localStorage.getItem('merko_map_app');
    if (last) out = [...out.filter((a) => a.id === last), ...out.filter((a) => a.id !== last)];
  } catch {}
  return out;
}

function open(url: string) {
  if (!/^https?:/.test(url)) {
    window.location.href = url;
    return;
  }
  const wa = (window as any).Telegram?.WebApp;
  if (wa?.openLink && wa.initData) wa.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

/** Manzil qatori: bosilganda "Qaysi xaritada ochish" tanlovi chiqadi (belgilangan nuqta bo'yicha). */
export function AddressRow({
  target,
  className = '',
  labelClassName = '',
  iconClassName = 'text-rose',
}: {
  target: Target;
  className?: string;
  labelClassName?: string;
  iconClassName?: string;
}) {
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setSheet(true)} className={`flex w-full items-center gap-3 text-left ${className}`}>
        <MapPin size={19} className={`shrink-0 ${iconClassName}`} />
        <span className={`flex-1 ${labelClassName}`}>{target.address || "Xaritada ko'rish"}</span>
        <span className={`flex h-9 shrink-0 items-center gap-1 rounded-full bg-white/70 px-3 text-[13px] font-semibold ${iconClassName}`}>
          <MapIcon size={15} /> Xaritada
        </span>
      </button>
      {sheet && <OpenInMapsSheet target={target} onClose={() => setSheet(false)} />}
    </>
  );
}

export function OpenInMapsSheet({ target, onClose }: { target: Target; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  if (typeof document === 'undefined') return null;
  const list = apps(target);
  const copy = async () => {
    const txt = target.address || (target.lat != null ? `${target.lat}, ${target.lng}` : target.name);
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-[28px] bg-white px-5 pt-2.5 text-slate-900 shadow-2xl"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)', animation: 'sheet-up .25s cubic-bezier(.16,1,.3,1)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200" />
        <div className="mb-5 flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#4745DB]/10 text-[#4745DB]">
            <MapPin size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-bold leading-tight">{target.name}</p>
            {target.address && <p className="mt-0.5 line-clamp-2 text-[13.5px] leading-snug text-slate-500">{target.address}</p>}
          </div>
          <button type="button" onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500" aria-label="close">
            <X size={18} />
          </button>
        </div>

        <p className="mb-3 text-[13px] font-medium text-slate-400">Qaysi ilovada ochamiz?</p>
        <div className="grid grid-cols-4 gap-x-2 gap-y-4">
          {list.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem('merko_map_app', a.id);
                } catch {}
                open(a.url);
                onClose();
              }}
              className="group flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
            >
              {a.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.img} alt="" className="h-[60px] w-[60px] rounded-[16px] shadow-[0_1px_3px_rgba(15,23,42,.12)] ring-1 ring-black/5" />
              ) : (
                <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[16px] bg-slate-100 text-slate-500 ring-1 ring-black/5">
                  <MoreHorizontal size={26} />
                </span>
              )}
              <span className="text-center text-[12px] font-medium leading-tight text-slate-700">{a.name}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={copy}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-100 text-[15px] font-semibold text-slate-700 active:bg-slate-200"
        >
          {copied ? <Check size={18} className="text-emerald-600" /> : <Copy size={18} />}
          {copied ? 'Nusxa olindi' : 'Manzilni nusxalash'}
        </button>
      </div>
    </div>,
    document.body
  );
}
