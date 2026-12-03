'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

export type MapPoint = { id: string; lat: number; lng: number; title: string; subtitle?: string | null; logo?: string | null };

// OpenStreetMap'ning o'z xarita plitkalari — kalit talab qilmaydi (atributsiya majburiy).
const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const TASHKENT: [number, number] = [41.311, 69.279];

function pinHtml(logo?: string | null) {
  const inner = logo
    ? `<img src="${logo.replace(/"/g, '')}" style="width:100%;height:100%;object-fit:contain;padding:3px;border-radius:999px;background:#fff" />`
    : `<div style="width:12px;height:12px;border-radius:999px;background:#fff"></div>`;
  return `<div style="width:40px;height:40px;border-radius:999px;background:#4745DB;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,.25);overflow:hidden">${inner}</div>`;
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
        const icon = L.divIcon({ html: pinHtml(p.logo), className: '', iconSize: [40, 40], iconAnchor: [20, 20] });
        const m = L.marker([p.lat, p.lng], { icon }).addTo(map);
        m.bindTooltip(p.title, { direction: 'top', offset: [0, -20] });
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

/** Bitta nuqtani tanlash: xaritaga bosish yoki belgini surish. */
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
  const markerRef = useRef<any>(null);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      const start: [number, number] = value ? [value.lat, value.lng] : TASHKENT;
      const map = L.map(el.current).setView(start, value ? 16 : 11);
      L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map);
      const icon = L.divIcon({ html: pinHtml(null), className: '', iconSize: [40, 40], iconAnchor: [20, 20] });
      const place = (lat: number, lng: number) => {
        if (!markerRef.current) {
          markerRef.current = L.marker([lat, lng], { icon, draggable: true }).addTo(map);
          markerRef.current.on('dragend', () => {
            const p = markerRef.current.getLatLng();
            cb.current({ lat: p.lat, lng: p.lng });
          });
        } else markerRef.current.setLatLng([lat, lng]);
      };
      if (value) place(value.lat, value.lng);
      map.on('click', (e: any) => {
        place(e.latlng.lat, e.latlng.lng);
        cb.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      mapRef.current = { map, place };
      // To'liq ekranli oynada konteyner o'lchami keyin aniqlanadi.
      setTimeout(() => map.invalidateSize(), 150);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tashqaridan (masalan "Mening joylashuvim") o'zgarsa — xaritani siljitamiz.
  useEffect(() => {
    if (!value || !mapRef.current) return;
    mapRef.current.place(value.lat, value.lng);
    mapRef.current.map.setView([value.lat, value.lng], Math.max(mapRef.current.map.getZoom(), 16));
  }, [value?.lat, value?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className={`z-0 overflow-hidden rounded-2xl ${className}`} />;
}

