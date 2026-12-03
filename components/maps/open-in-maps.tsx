'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Car, ChevronRight, Map as MapIcon, MapPin, Navigation, X } from 'lucide-react';

type Target = { lat: number | null; lng: number | null; name: string; address?: string | null };

function apps(t: Target) {
  const has = t.lat != null && t.lng != null;
  const ll = has ? `${t.lat},${t.lng}` : '';
  const q = encodeURIComponent(t.address || t.name);
  return [
    {
      id: 'yandex',
      name: 'Yandex Xaritalar',
      icon: MapPin,
      color: '#FC3F1D',
      url: has ? `https://yandex.uz/maps/?pt=${t.lng},${t.lat}&z=17&l=map` : `https://yandex.uz/maps/?text=${q}`,
    },
    {
      id: 'google',
      name: 'Google Maps',
      icon: MapIcon,
      color: '#1A73E8',
      url: has ? `https://www.google.com/maps/search/?api=1&query=${ll}` : `https://www.google.com/maps/search/?api=1&query=${q}`,
    },
    {
      id: 'apple',
      name: 'Apple Xaritalar',
      icon: Navigation,
      color: '#34C759',
      url: has ? `https://maps.apple.com/?ll=${ll}&q=${encodeURIComponent(t.name)}` : `https://maps.apple.com/?q=${q}`,
    },
    {
      id: '2gis',
      name: '2GIS',
      icon: MapPin,
      color: '#19AA1E',
      url: has ? `https://2gis.uz/geo/${t.lng},${t.lat}` : `https://2gis.uz/search/${q}`,
    },
    ...(has
      ? [
          {
            id: 'taxi',
            name: 'Yandex Go (taksi)',
            icon: Car,
            color: '#FFCC00',
            url: `https://3.redirect.appmetrica.yandex.com/route?end-lat=${t.lat}&end-lon=${t.lng}&appmetrica_tracking_id=1178268795219780156`,
          },
        ]
      : []),
  ];
}

function open(url: string) {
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
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-[32px] bg-white px-4 pt-5 text-slate-900"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[19px] font-bold">Qaysi ilovada ochish</p>
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100" aria-label="close">
            <X size={18} />
          </button>
        </div>
        {target.address && <p className="mb-3 text-[14px] text-slate-500">{target.address}</p>}
        <div className="overflow-hidden rounded-2xl bg-slate-50">
          {apps(target).map((a, i) => {
            const Icon = a.icon;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  open(a.url);
                  onClose();
                }}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-slate-100 ${i ? 'border-t border-slate-200/70' : ''}`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: a.color }}>
                  <Icon size={20} />
                </span>
                <span className="flex-1 text-[16px] font-medium">{a.name}</span>
                <ChevronRight size={18} className="text-slate-300" />
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
