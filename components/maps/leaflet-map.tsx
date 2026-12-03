'use client';

import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';

export type MapPoint = { id: string; lat: number; lng: number; title: string; subtitle?: string | null; logo?: string | null };

// OpenStreetMap'ning o'z xarita plitkalari — kalit talab qilmaydi (atributsiya majburiy).
const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const TASHKENT: [number, number] = [41.311, 69.279];

function pinHtml(logo?: string | null) {
  const inner = logo
    ? `<img src="${logo.replace(/"/g, '')}" style="width:26px;height:26px;object-fit:contain;border-radius:999px;background:#fff" />`
    : `<div style="width:12px;height:12px;border-radius:999px;background:#fff"></div>`;
  return `<div style="position:relative;width:40px;height:52px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.25))">
    <svg width="40" height="52" viewBox="0 0 44 56" style="position:absolute;inset:0"><path d="M22 55c0 0 20-19.6 20-33C42 10.4 33 1 22 1S2 10.4 2 22c0 13.4 20 33 20 33z" fill="#4745DB" stroke="#fff" stroke-width="2.5"/></svg>
    <div style="position:absolute;left:50%;top:20px;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;width:30px;height:30px">${inner}</div>
  </div>`;
}

/** Bir nechta do'konni xaritada ko'rsatadi; belgiga bosilsa onSelect chaqiriladi. */
export function StoresMap({ points, onSelect, className = '' }: { points: MapPoint[]; onSelect?: (id: string) => void; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: any;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      map = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(TASHKENT, 11);
      L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map);
      const bounds: [number, number][] = [];
      for (const p of points) {
        const icon = L.divIcon({ html: pinHtml(p.logo), className: '', iconSize: [40, 52], iconAnchor: [20, 52] });
        const m = L.marker([p.lat, p.lng], { icon }).addTo(map);
        m.bindTooltip(p.title, { direction: 'top', offset: [0, -52] });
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
