'use client';

import { useState } from 'react';
import { ChevronRight, Clock, MapPin, Navigation, Phone, Share2, Store } from 'lucide-react';
import { OpenInMapsSheet } from '@/components/maps/open-in-maps';
import { BrandIcon } from '@/components/store/brand-icon';
import { STORE_PLATFORMS } from '@/lib/store-page/platforms';
import { openNow } from '@/lib/store-page/schedule';
import type { PublicStore } from '@/lib/store-page/public';

/** Do'kon sahifasining boshi — Telegram mini ilovadagi do'kon sahifasi bilan bir xil. */
export function StoreHeader({ store, qrKey }: { store: PublicStore; qrKey: string | null }) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [mapSheet, setMapSheet] = useState(false);

  const digits = store.phone ? store.phone.replace(/\D/g, '') : '';
  const prettyPhone =
    digits.length === 12 ? `+${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}` : store.phone ?? '';
  const hasGeo = store.lat != null || !!store.address;
  const socials = (store.links ?? []).filter((l) => l.platform !== 'location' && !(l.platform === 'phone' && digits));
  const status = store.schedule ? openNow(store.schedule) : null;

  const call = () => {
    if (digits) window.location.href = `tel:+${digits}`;
  };
  const share = () => {
    const url = `${window.location.origin}/s/${store.slug}${qrKey ? `?k=${qrKey}` : ''}`;
    if (navigator.share) void navigator.share({ title: store.name, url }).catch(() => {});
    else window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(store.name)}`, '_blank');
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-[26px] bg-surface shadow-[0_2px_14px_rgba(71,69,219,0.06)]">
        <div className="flex items-center gap-4 p-4 pb-3">
          <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-rose/[0.08] text-rose shadow-[0_4px_14px_rgba(15,23,42,0.10)] ring-1 ring-black/5">
            {store.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.logo} alt={store.name} className="h-full w-full bg-white object-cover" />
            ) : (
              <Store size={32} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[24px] font-bold leading-tight text-ink">{store.name}</h1>
            {status && (
              <span className={`mt-1 flex items-center gap-1.5 truncate text-[13px] font-medium ${status.open ? 'text-sage' : 'text-danger'}`}>
                <span className={`h-2 w-2 shrink-0 rounded-full ${status.open ? 'bg-sage' : 'bg-danger'}`} />
                <span className="truncate">
                  {status.open ? 'Ochiq' : 'Yopiq'} · {status.note}
                </span>
              </span>
            )}
            {store.bio && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-warm-gray">{store.bio}</p>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 px-4 pb-4">
          {[
            { key: 'call', icon: Phone, label: "Qo'ng'iroq", on: call, ok: !!digits },
            { key: 'map', icon: Navigation, label: "Yo'l", on: () => setMapSheet(true), ok: hasGeo },
            { key: 'share', icon: Share2, label: 'Ulashish', on: share, ok: true },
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

        {(hasGeo || store.hours || digits) && (
          <>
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
              {hasGeo && (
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
              {store.hours && (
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
                <a href={`tel:+${digits}`} className="flex w-full items-center gap-3 border-t border-ink/[0.06] px-4 py-3.5 text-left active:bg-ink/[0.03]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70">
                    <Phone size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] text-warm-gray">Telefon</span>
                    <span className="block font-data text-[15px] text-rose">{prettyPhone}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-ink/25" />
                </a>
              )}
            </div>
          </>
        )}
      </div>

      {socials.length > 0 && (
        <div
          className={`grid gap-2.5 ${socials.length === 1 ? 'grid-cols-1' : socials.length === 2 ? 'grid-cols-2' : socials.length === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}
        >
          {socials.map((l, i) => {
            const name = l.label || STORE_PLATFORMS.find((p) => p.id === l.platform)?.name || 'Havola';
            return (
              <a
                key={i}
                href={l.url}
                target={l.url.startsWith('tel:') ? undefined : '_blank'}
                rel="noopener noreferrer"
                aria-label={name}
                className="flex min-w-0 flex-col items-center gap-2 rounded-[22px] border border-black/[0.05] bg-surface px-2 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-transform active:scale-95"
              >
                <BrandIcon platform={l.platform} size={44} square />
                <span className="w-full truncate text-center text-[13px] font-semibold text-ink">{name}</span>
              </a>
            );
          })}
        </div>
      )}

      {mapSheet && <OpenInMapsSheet target={{ lat: store.lat, lng: store.lng, name: store.name, address: store.address }} onClose={() => setMapSheet(false)} />}
    </div>
  );
}
