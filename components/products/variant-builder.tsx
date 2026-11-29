'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, X, Layers, Wand2 } from 'lucide-react';

/**
 * Mahsulot variantlari quruvchisi (rang × o'lcham × ...).
 * Har bir kombinatsiya — alohida sotiladigan mahsulot (o'z SKU, shtrix-kod,
 * narx va qoldig'i bilan), asosiy (ota) mahsulotga bog'langan.
 */

export type VariantOption = { name: string; values: string[] };
export type VariantRow = {
  key: string;
  attributes: Record<string, string>;
  sku: string;
  barcode: string;
  salePrice: string;
  costPrice: string;
  quantity: string;
  enabled: boolean;
};

const PRESETS: { name: string; values: string[] }[] = [
  { name: 'Rang', values: ['Qora', 'Oq', 'Kulrang', "Ko'k", 'Qizil', 'Bej'] },
  { name: "O'lcham", values: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  { name: 'Hajm', values: ['30 ml', '50 ml', '100 ml'] },
];

function translit(s: string) {
  return s
    .toUpperCase()
    .replace(/[ʻʼ'`]/g, '')
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9А-ЯЁ]/g, '')
    .slice(0, 6);
}

function combos(options: VariantOption[]): Record<string, string>[] {
  const valid = options.filter((o) => o.name.trim() && o.values.length > 0);
  if (valid.length === 0) return [];
  return valid.reduce<Record<string, string>[]>(
    (acc, o) => acc.flatMap((a) => o.values.map((v) => ({ ...a, [o.name.trim()]: v }))),
    [{}]
  );
}

export function VariantBuilder({
  baseSku,
  baseSale,
  baseCost,
  onChange,
}: {
  baseSku: string;
  baseSale: string;
  baseCost: string;
  onChange: (data: { options: VariantOption[]; rows: VariantRow[] }) => void;
}) {
  const [options, setOptions] = useState<VariantOption[]>([{ name: 'Rang', values: [] }]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [rows, setRows] = useState<VariantRow[]>([]);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkQty, setBulkQty] = useState('');

  // Kombinatsiyalar o'zgarsa — qatorlarni qayta quramiz (kiritilganlarni saqlab).
  const combinations = useMemo(() => combos(options), [options]);
  useEffect(() => {
    setRows((prev) => {
      const old = new Map(prev.map((r) => [r.key, r]));
      return combinations.map((attrs) => {
        const key = Object.entries(attrs)
          .map(([k, v]) => `${k}=${v}`)
          .join('|');
        const prevRow = old.get(key);
        if (prevRow) return prevRow;
        const suffix = Object.values(attrs).map(translit).join('-');
        return {
          key,
          attributes: attrs,
          sku: baseSku ? `${baseSku}-${suffix}` : '',
          barcode: '',
          salePrice: baseSale,
          costPrice: baseCost,
          quantity: '',
          enabled: true,
        };
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combinations]);

  useEffect(() => {
    onChange({ options, rows });
  }, [options, rows, onChange]);

  function addValue(i: number, raw: string) {
    const vals = raw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (!vals.length) return;
    setOptions((o) => o.map((op, j) => (j === i ? { ...op, values: [...new Set([...op.values, ...vals])] } : op)));
    setDrafts((d) => ({ ...d, [i]: '' }));
  }

  const patch = (key: string, p: Partial<VariantRow>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const active = rows.filter((r) => r.enabled);

  return (
    <div className="space-y-4">
      {options.map((op, i) => (
        <div key={i} className="rounded-2xl border border-ink/10 bg-ink/[0.02] p-3.5">
          <div className="flex items-center gap-2">
            <input
              value={op.name}
              onChange={(e) => setOptions((o) => o.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              placeholder="Xususiyat (masalan: Rang)"
              className="h-10 min-w-0 flex-1 rounded-xl bg-surface px-3 text-[15px] font-semibold text-ink outline-none ring-1 ring-ink/10 focus:ring-rose/50"
            />
            {options.length > 1 && (
              <button
                type="button"
                onClick={() => setOptions((o) => o.filter((_, j) => j !== i))}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-warm-gray hover:bg-ink/[0.05]"
                aria-label="O'chirish"
              >
                <X size={18} />
              </button>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {op.values.map((v) => (
              <span key={v} className="flex items-center gap-1 rounded-full bg-rose/[0.1] py-1 pl-3 pr-1.5 text-[14px] font-medium text-rose">
                {v}
                <button
                  type="button"
                  onClick={() => setOptions((o) => o.map((x, j) => (j === i ? { ...x, values: x.values.filter((y) => y !== v) } : x)))}
                  className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-rose/20"
                  aria-label="×"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            <input
              value={drafts[i] ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                if (v.endsWith(',')) addValue(i, v);
                else setDrafts((d) => ({ ...d, [i]: v }));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addValue(i, drafts[i] ?? '');
                }
              }}
              onBlur={() => addValue(i, drafts[i] ?? '')}
              placeholder={op.values.length ? "+ qiymat" : 'Qiymatlar: Qora, Oq… (Enter)'}
              className="h-8 min-w-[140px] flex-1 rounded-full bg-transparent px-2 text-[14px] text-ink outline-none placeholder:text-warm-gray"
            />
          </div>
          {op.values.length === 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(PRESETS.find((p) => p.name.toLowerCase() === op.name.trim().toLowerCase())?.values ?? []).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => addValue(i, v)}
                  className="rounded-full border border-dashed border-ink/20 px-2.5 py-1 text-[13px] text-ink/60 hover:border-rose hover:text-rose"
                >
                  + {v}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {options.length < 3 && (
        <div className="flex flex-wrap gap-2">
          {PRESETS.filter((p) => !options.some((o) => o.name.trim().toLowerCase() === p.name.toLowerCase())).map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setOptions((o) => [...o, { name: p.name, values: [] }])}
              className="flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.05] px-3.5 text-[14px] font-medium text-ink/70 hover:bg-ink/[0.08]"
            >
              <Plus size={15} /> {p.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOptions((o) => [...o, { name: '', values: [] }])}
            className="flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.05] px-3.5 text-[14px] font-medium text-ink/70 hover:bg-ink/[0.08]"
          >
            <Plus size={15} /> Boshqa xususiyat
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <div className="rounded-2xl border border-ink/10">
          <div className="flex flex-wrap items-center gap-2 border-b border-ink/10 bg-ink/[0.02] px-3.5 py-3">
            <Layers size={17} className="text-rose" />
            <span className="mr-auto text-[14px] font-semibold text-ink">
              {active.length} ta variant
            </span>
            <input
              value={bulkPrice}
              onChange={(e) => setBulkPrice(e.target.value.replace(/\D/g, ''))}
              placeholder="Narx hammasiga"
              inputMode="numeric"
              className="h-9 w-[130px] rounded-lg bg-surface px-2.5 text-[14px] outline-none ring-1 ring-ink/10"
            />
            <input
              value={bulkQty}
              onChange={(e) => setBulkQty(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder="Qoldiq hammasiga"
              inputMode="decimal"
              className="h-9 w-[130px] rounded-lg bg-surface px-2.5 text-[14px] outline-none ring-1 ring-ink/10"
            />
            <button
              type="button"
              onClick={() =>
                setRows((r) =>
                  r.map((x) => ({ ...x, ...(bulkPrice ? { salePrice: bulkPrice } : {}), ...(bulkQty ? { quantity: bulkQty } : {}) }))
                )
              }
              className="flex h-9 items-center gap-1.5 rounded-lg bg-rose px-3 text-[14px] font-semibold text-white"
            >
              <Wand2 size={15} /> Qo'llash
            </button>
          </div>
          <div className="max-h-[420px] divide-y divide-ink/[0.06] overflow-y-auto">
            {rows.map((r) => (
              <div key={r.key} className={`grid grid-cols-2 gap-2 px-3.5 py-3 sm:grid-cols-[1.4fr_1fr_1fr_0.8fr_0.7fr_auto] sm:items-center ${r.enabled ? '' : 'opacity-40'}`}>
                <div className="col-span-2 flex flex-wrap gap-1 sm:col-span-1">
                  {Object.values(r.attributes).map((v) => (
                    <span key={v} className="rounded-md bg-ink/[0.06] px-2 py-0.5 text-[13px] font-semibold text-ink">
                      {v}
                    </span>
                  ))}
                </div>
                <input value={r.sku} onChange={(e) => patch(r.key, { sku: e.target.value })} placeholder="SKU (avto)" className="h-9 rounded-lg bg-ink/[0.04] px-2.5 text-[13px] outline-none focus:ring-1 focus:ring-rose/50" />
                <input value={r.barcode} onChange={(e) => patch(r.key, { barcode: e.target.value })} placeholder="Shtrix-kod" className="h-9 rounded-lg bg-ink/[0.04] px-2.5 text-[13px] outline-none focus:ring-1 focus:ring-rose/50" />
                <input value={r.salePrice} onChange={(e) => patch(r.key, { salePrice: e.target.value.replace(/\D/g, '') })} inputMode="numeric" placeholder="Narx" className="h-9 rounded-lg bg-ink/[0.04] px-2.5 text-[13px] outline-none focus:ring-1 focus:ring-rose/50" />
                <input value={r.quantity} onChange={(e) => patch(r.key, { quantity: e.target.value.replace(/[^\d.]/g, '') })} inputMode="decimal" placeholder="Qoldiq" className="h-9 rounded-lg bg-ink/[0.04] px-2.5 text-[13px] outline-none focus:ring-1 focus:ring-rose/50" />
                <button
                  type="button"
                  onClick={() => patch(r.key, { enabled: !r.enabled })}
                  className="h-9 rounded-lg px-2 text-[13px] font-medium text-ink/60 hover:bg-ink/[0.05]"
                  title={r.enabled ? 'Bu kombinatsiyani chiqarib tashlash' : 'Qaytarish'}
                >
                  {r.enabled ? <X size={16} /> : <Plus size={16} />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
