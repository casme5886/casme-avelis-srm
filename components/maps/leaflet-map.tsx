'use client';

import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';

export type MapPoint = { id: string; lat: number; lng: number; title: string; subtitle?: string | null; logo?: string | null };

// OpenStreetMap'ning o'z xarita plitkalari — kalit talab qilmaydi (atributsiya majburiy).
const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
// OSM litsenziyasi atributsiyani talab qiladi — faqat kichik "© OSM" qoldiriladi (Leaflet yozuvi va bayroq olib tashlangan).
const ATTR = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OSM</a>';
function slimAttribution(map: any) {
  map.attributionControl?.setPrefix(false);
  const c = map.attributionControl?.getContainer?.() as HTMLElement | undefined;
  if (c) c.style.cssText += ';background:rgba(255,255,255,.55);font-size:9px;line-height:1.4;padding:0 5px;border-radius:6px 0 0 0;color:#64748b';
}
const TASHKENT: [number, number] = [41.311, 69.279];

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Zamonaviy belgi: tepada dumaloq oq "bosh" ichida do'kon logosi, pastda uchli dum va nom yorlig'i. */
function pinHtml(logo: string | null | undefined, title: string) {
  const initials = esc(
    title
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '•'
  );
  const inner = logo
    ? `<img src="${esc(logo)}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${initials}',style:'font:700 16px system-ui;color:#4745DB'}))" />`
    : `<span style="font:700 16px/1 system-ui,-apple-system,sans-serif;color:#4745DB">${initials}</span>`;
  return `<div style="position:relative;width:56px;height:76px;display:flex;flex-direction:column;align-items:center">
    <div style="width:52px;height:52px;border-radius:999px;background:#fff;border:3px solid #4745DB;box-shadow:0 6px 16px rgba(71,69,219,.35),0 2px 4px rgba(0,0,0,.15);overflow:hidden;display:flex;align-items:center;justify-content:center;box-sizing:border-box">${inner}</div>
    <div style="width:0;height:0;margin-top:-2px;border-left:8px solid transparent;border-right:8px solid transparent;border-top:12px solid #4745DB;filter:drop-shadow(0 3px 2px rgba(0,0,0,.18))"></div>
    <div style="width:8px;height:4px;margin-top:2px;border-radius:999px;background:rgba(0,0,0,.22);filter:blur(1px)"></div>
    <div style="position:absolute;top:70px;left:50%;transform:translateX(-50%);white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;padding:3px 9px;border-radius:999px;background:#fff;color:#0f172a;font:600 12px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.18)">${esc(title)}</div>
  </div>`;
}

/** Bir nechta do'konni xaritada ko'rsatadi; belgiga bosilsa onSelect chaqiriladi. */
export function StoresMap({
  points,
  onSelect,
  onBackground,
  className = '',
}: {
  points: MapPoint[];
  onSelect?: (id: string) => void;
  onBackground?: () => void;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: any;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      map = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(TASHKENT, 11);
      L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map);
      slimAttribution(map);
      map.on('click', () => onBackground?.());
      const bounds: [number, number][] = [];
      for (const p of points) {
        const icon = L.divIcon({ html: pinHtml(p.logo, p.title), className: '', iconSize: [56, 70], iconAnchor: [28, 62] });
        const m = L.marker([p.lat, p.lng], { icon }).addTo(map);
        m.on('click', () => onSelect?.(p.id));
        bounds.push([p.lat, p.lng]);
      }
      setTimeout(() => map.invalidateSize(), 150);
      if (bounds.length === 1) map.setView(bounds[0], 15);
      else if (bounds.length > 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(points)]);
  return <div ref={el} className={`z-0 overflow-hidden rounded-[22px] ${className}`} />;
}

/**
 * Joy tanlash (Yandex uslubi): belgi doim xarita O'RTASIDA turadi, xarita
 * uning ostida suriladi. To'xtaganda markaz koordinatasi qaytariladi.
 */
export function LocationPicker({
  value,
  onChange,
  className = '',
}: {
  value: { lat: number; lng: number } | null;
  onChange: (v: { lat: number; lng: number }) => void;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  const [moving, setMoving] = useState(false);
  const lastSet = useRef<string>('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      const start: [number, number] = value ? [value.lat, value.lng] : TASHKENT;
      const map = L.map(el.current, { zoomControl: false }).setView(start, value ? 17 : 12);
      L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map);
      slimAttribution(map);
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      map.on('movestart', () => setMoving(true));
      map.on('moveend', () => {
        setMoving(false);
        const c = map.getCenter();
        lastSet.current = `${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;
        cb.current({ lat: c.lat, lng: c.lng });
      });
      mapRef.current = map;
      setTimeout(() => {
        map.invalidateSize();
        const c = map.getCenter();
        lastSet.current = `${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;
        cb.current({ lat: c.lat, lng: c.lng });
      }, 200);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tashqaridan (qidiruv yoki "Mening joylashuvim") o'zgarsa — xaritani o'sha joyga olib boramiz.
  useEffect(() => {
    if (!value || !mapRef.current) return;
    const key = `${value.lat.toFixed(6)},${value.lng.toFixed(6)}`;
    if (key === lastSet.current) return;
    lastSet.current = key;
    mapRef.current.flyTo([value.lat, value.lng], Math.max(mapRef.current.getZoom(), 17), { duration: 0.6 });
  }, [value?.lat, value?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`}>
      <div ref={el} className="absolute inset-0 z-0" />
      {/* O'rtadagi belgi */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full">
        <div className={`flex flex-col items-center transition-transform duration-200 ${moving ? '-translate-y-3' : ''}`}>
          <svg width="44" height="56" viewBox="0 0 44 56" fill="none" aria-hidden="true">
            <path d="M22 55c0 0 20-19.6 20-33C42 10.4 33 1 22 1S2 10.4 2 22c0 13.4 20 33 20 33z" fill="#4745DB" stroke="#fff" strokeWidth="2.5" />
            <circle cx="22" cy="22" r="8" fill="#fff" />
          </svg>
        </div>
      </div>
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 z-[499] h-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/25 blur-[1px] transition-all duration-200 ${moving ? 'w-3 opacity-60' : 'w-5 opacity-100'}`}
      />
    </div>
  );
}
