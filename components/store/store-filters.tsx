'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Search, SlidersHorizontal, X } from 'lucide-react';

type Facet = { name: string; n: number };
type Value = { category: string | null; brand: string | null };

/** Do'kon sahifasi: tezkor qidiruv + kategoriya/brend filtri (mini ilovadagidek). */
export function StoreFilters({
  slug,
  q,
  value,
  facets,
  qrKey,
}: {
  slug: string;
  q: string;
  value: Value;
  facets: { categories: Facet[]; brands: Facet[] } | null;
  qrKey: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(q);
  const [sheet, setSheet] = useState(false);
  const first = useRef(true);

  const go = (next: { q?: string; category?: string | null; brand?: string | null }) => {
    const o: Record<string, string> = {};
    const nq = next.q ?? text;
    const c = next.category !== undefined ? next.category : value.category;
    const b = next.brand !== undefined ? next.brand : value.brand;
    if (nq.trim()) o.q = nq.trim();
    if (c) o.c = c;
    if (b) o.b = b;
    if (qrKey) o.k = qrKey;
    const s = new URLSearchParams(o).toString();
    start(() => router.replace(`/s/${slug}${s ? `?${s}` : ''}`, { scroll: false }));
  };

  // Yozish bilan qidirish (300 ms kutib)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const h = setTimeout(() => go({ q: text }), 300);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const active = (value.category ? 1 : 0) + (value.brand ? 1 : 0);
  const hasFacets = !!facets && (facets.categories.length > 0 || facets.brands.length > 0);

  return (
    <>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.blur(), go({ q: text }))}
            placeholder="Mahsulot, brend yoki shtrix-kod"
            enterKeyHint="search"
            className="h-12 w-full rounded-2xl bg-white pl-11 pr-10 text-[16px] shadow-sm outline-none focus:ring-2 focus:ring-[#4745DB]/30"
          />
          {pending ? (
            <Loader2 size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
          ) : (
            text && (
              <button
                type="button"
                onClick={() => setText('')}
                aria-label="Tozalash"
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400"
              >
                <X size={16} />
              </button>
            )
          )}
        </div>
        {hasFacets && (
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label="Filtr"
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${active ? 'bg-[#4745DB] text-white' : 'bg-white text-[#4745DB]'}`}
          >
            <SlidersHorizontal size={20} />
            {active > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-[#4745DB] shadow">
                {active}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Tanlangan filtrlar va tezkor kategoriyalar */}
      {(active > 0 || (facets && facets.categories.length > 1)) && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {value.brand && (
            <button
              type="button"
              onClick={() => go({ brand: null })}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#4745DB] px-4 py-2 text-[14px] font-semibold text-white"
            >
              {value.brand} <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => go({ category: null })}
            className={`shrink-0 rounded-full px-4 py-2 text-[14px] font-semibold ${!value.category ? 'bg-[#4745DB] text-white' : 'bg-white text-slate-700 shadow-sm'}`}
          >
            Hammasi
          </button>
          {(facets?.categories ?? []).map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => go({ category: value.category === c.name ? null : c.name })}
              className={`shrink-0 rounded-full px-4 py-2 text-[14px] font-semibold ${value.category === c.name ? 'bg-[#4745DB] text-white' : 'bg-white text-slate-700 shadow-sm'}`}
            >
              {c.name} <span className="opacity-60">{c.n}</span>
            </button>
          ))}
        </div>
      )}

      {sheet && facets && (
        <FilterSheet
          facets={facets}
          value={value}
          onClose={() => setSheet(false)}
          onApply={(v) => {
            setSheet(false);
            go({ category: v.category, brand: v.brand });
          }}
        />
      )}
    </>
  );
}

function FilterSheet({
  facets,
  value,
  onClose,
  onApply,
}: {
  facets: { categories: Facet[]; brands: Facet[] };
  value: Value;
  onClose: () => void;
  onApply: (v: Value) => void;
}) {
  const [v, setV] = useState(value);
  const [tab, setTab] = useState<'category' | 'brand'>(facets.categories.length ? 'category' : 'brand');
  const [find, setFind] = useState('');
  const all = tab === 'category' ? facets.categories : facets.brands;
  const list = find.trim() ? all.filter((x) => x.name.toLowerCase().includes(find.trim().toLowerCase())) : all;
  const cur = v[tab];
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-t-[28px] bg-white pt-4 text-slate-900"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15" />
        <div className="flex items-center justify-between px-5 pb-3">
          <p className="text-[20px] font-bold">Filtr</p>
          <button type="button" onClick={() => setV({ category: null, brand: null })} className="text-[15px] font-semibold text-[#4745DB]">
            Tozalash
          </button>
        </div>
        <div className="mx-5 grid grid-cols-2 gap-1 rounded-2xl bg-black/[0.05] p-1">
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
              onClick={() => (setTab(k), setFind(''))}
              className={`h-10 rounded-xl text-[14px] font-semibold disabled:opacity-40 ${tab === k ? 'bg-white text-[#4745DB] shadow-sm' : 'text-slate-500'}`}
            >
              {label}
              {sel ? ' · 1' : ''}
            </button>
          ))}
        </div>
        {all.length > 8 && (
          <div className="relative mx-5 mt-3">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder={tab === 'brand' ? 'Brendni qidirish' : 'Kategoriyani qidirish'}
              className="h-11 w-full rounded-xl bg-black/[0.05] pl-10 pr-3 text-[15px] outline-none"
            />
          </div>
        )}
        <div className="mt-2 flex-1 overflow-y-auto px-3">
          <button
            type="button"
            onClick={() => setV((x) => ({ ...x, [tab]: null }))}
            className={`flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-[16px] ${!cur ? 'font-semibold text-[#4745DB]' : ''}`}
          >
            <span className="flex-1">Barchasi</span>
            {!cur && <span>✓</span>}
          </button>
          {list.map((it) => (
            <button
              key={it.name}
              type="button"
              onClick={() => setV((x) => ({ ...x, [tab]: it.name }))}
              className={`flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-[16px] ${cur === it.name ? 'bg-[#4745DB]/[0.08] font-semibold text-[#4745DB]' : ''}`}
            >
              <span className="min-w-0 flex-1 truncate">{it.name}</span>
              <span className="text-[13px] text-slate-400">{it.n}</span>
              {cur === it.name && <span>✓</span>}
            </button>
          ))}
        </div>
        <div className="px-5 pt-3">
          <button type="button" onClick={() => onApply(v)} className="h-14 w-full rounded-2xl bg-[#4745DB] text-[16px] font-semibold text-white">
            Ko&apos;rsatish
          </button>
        </div>
      </div>
    </div>
  );
}
