'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, X, Layers, Check, RotateCcw, ScanBarcode } from 'lucide-react';
import { BarcodeScannerModal } from './barcode-scanner-modal';
import { useTranslation } from '@/lib/i18n/language-context';
import type { Language } from '@/lib/i18n/translations';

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

type Preset = { id: string; name: Record<Language, string>; values: Record<Language, string[]> };

/** Tayyor xususiyatlar — tanlangan tilda. */
const PRESETS: Preset[] = [
  {
    id: 'color',
    name: { uz: 'Rang', ru: 'Цвет', en: 'Color' },
    values: {
      uz: ['Qora', 'Oq', 'Kulrang', "Ko'k", 'Qizil', 'Yashil', 'Sariq', 'Pushti', 'Bej', 'Jigarrang', 'Binafsha'],
      ru: ['Чёрный', 'Белый', 'Серый', 'Синий', 'Красный', 'Зелёный', 'Жёлтый', 'Розовый', 'Бежевый', 'Коричневый', 'Фиолетовый'],
      en: ['Black', 'White', 'Grey', 'Blue', 'Red', 'Green', 'Yellow', 'Pink', 'Beige', 'Brown', 'Purple'],
    },
  },
  {
    // G'iloflar (chexol), himoya oynalari va h.k. uchun
    id: 'phone',
    name: { uz: 'Telefon modeli', ru: 'Модель телефона', en: 'Phone model' },
    values: { uz: ['iPhone 11', 'iPhone 12', 'iPhone 12 Pro', 'iPhone 13', 'iPhone 13 Pro', 'iPhone 13 Pro Max', 'iPhone 14', 'iPhone 14 Plus', 'iPhone 14 Pro', 'iPhone 14 Pro Max', 'iPhone 15', 'iPhone 15 Plus', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 16', 'iPhone 16 Plus', 'iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 17', 'iPhone 17 Air', 'iPhone 17 Pro', 'iPhone 17 Pro Max'], ru: ['iPhone 11', 'iPhone 12', 'iPhone 12 Pro', 'iPhone 13', 'iPhone 13 Pro', 'iPhone 13 Pro Max', 'iPhone 14', 'iPhone 14 Plus', 'iPhone 14 Pro', 'iPhone 14 Pro Max', 'iPhone 15', 'iPhone 15 Plus', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 16', 'iPhone 16 Plus', 'iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 17', 'iPhone 17 Air', 'iPhone 17 Pro', 'iPhone 17 Pro Max'], en: ['iPhone 11', 'iPhone 12', 'iPhone 12 Pro', 'iPhone 13', 'iPhone 13 Pro', 'iPhone 13 Pro Max', 'iPhone 14', 'iPhone 14 Plus', 'iPhone 14 Pro', 'iPhone 14 Pro Max', 'iPhone 15', 'iPhone 15 Plus', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 16', 'iPhone 16 Plus', 'iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 17', 'iPhone 17 Air', 'iPhone 17 Pro', 'iPhone 17 Pro Max'] },
  },
  {
    id: 'size',
    name: { uz: "O'lcham", ru: 'Размер', en: 'Size' },
    values: { uz: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'], ru: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'], en: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] },
  },
  {
    id: 'shoe',
    name: { uz: 'Poyabzal o‘lchami', ru: 'Размер обуви', en: 'Shoe size' },
    values: {
      uz: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'],
      ru: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'],
      en: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'],
    },
  },
  {
    id: 'volume',
    name: { uz: 'Hajm', ru: 'Объём', en: 'Volume' },
    values: {
      uz: ['15 ml', '30 ml', '50 ml', '100 ml', '150 ml', '200 ml', '500 ml'],
      ru: ['15 мл', '30 мл', '50 мл', '100 мл', '150 мл', '200 мл', '500 мл'],
      en: ['15 ml', '30 ml', '50 ml', '100 ml', '150 ml', '200 ml', '500 ml'],
    },
  },
  {
    id: 'weight',
    name: { uz: "Og'irlik", ru: 'Вес', en: 'Weight' },
    values: {
      uz: ['100 g', '250 g', '500 g', '1 kg', '2 kg', '5 kg'],
      ru: ['100 г', '250 г', '500 г', '1 кг', '2 кг', '5 кг'],
      en: ['100 g', '250 g', '500 g', '1 kg', '2 kg', '5 kg'],
    },
  },
];

const MAX_OPTIONS = 5; // xususiyatlar soni (rang, model, material…); variantlar jami 300 tagacha

/** SKU qo'shimchasi: «iPhone 13 Pro Max» → «IP13PRMA», «Qora» → «QORA» (oldin 6 harfga kesilib, hamma model «IPHONE» bo'lib qolardi) */
function translit(s: string) {
  const clean = (w: string) => w.toUpperCase().replace(/[ʻʼ'`‘]/g, '').replace(/[^A-Z0-9А-ЯЁ]/g, '');
  const words = s.split(/\s+/).map(clean).filter(Boolean);
  const whole = words.join('');
  if (whole.length <= 8) return whole;
  return words.map((w) => (/\d/.test(w) ? w : w.slice(0, 2))).join('').slice(0, 14);
}

function combos(options: VariantOption[]): Record<string, string>[] {
  const valid = options.filter((o) => o.name.trim() && o.values.length > 0);
  if (valid.length === 0) return [];
  return valid.reduce<Record<string, string>[]>((acc, o) => acc.flatMap((a) => o.values.map((v) => ({ ...a, [o.name.trim()]: v }))), [{}]);
}

function presetFor(name: string): Preset | undefined {
  const n = name.trim().toLowerCase();
  return PRESETS.find((p) => Object.values(p.name).some((x) => x.toLowerCase() === n));
}

export function VariantBuilder({
  baseSku,
  baseSale,
  baseCost,
  onChange,
  showQty = true,
}: {
  baseSku: string;
  baseSale: string;
  baseCost: string;
  /** Boshlang'ich qoldiq kiritish huquqi bo'lmasa (admin emas) — «Qoldiq» maydonlari ko'rsatilmaydi */
  showQty?: boolean;
  onChange: (data: { options: VariantOption[]; rows: VariantRow[] }) => void;
}) {
  const { t, language } = useTranslation();
  const [options, setOptions] = useState<VariantOption[]>(() => [{ name: PRESETS[0].name[language] ?? 'Rang', values: [] }]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [rows, setRows] = useState<VariantRow[]>([]);
  const [scanFor, setScanFor] = useState<string | null>(null);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkQty, setBulkQty] = useState('');

  // Til mount'dan keyin yuklanadi — hali qiymat tanlanmagan bo'lsa, birinchi xususiyat nomini moslaymiz.
  useEffect(() => {
    setOptions((o) =>
      o.length === 1 && o[0].values.length === 0 && presetFor(o[0].name)?.id === 'color' ? [{ name: PRESETS[0].name[language], values: [] }] : o
    );
  }, [language]);

  // Kombinatsiyalar o'zgarsa — qatorlarni qayta quramiz (kiritilganlarni saqlab).
  const combinations = useMemo(() => combos(options), [options]);
  useEffect(() => {
    setRows((prev) => {
      const old = new Map(prev.map((r) => [r.key, r]));
      const built = combinations.map((attrs) => {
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
      // Bir xil SKU chiqib qolsa (bazada takrorlanmas bo'lishi shart) — oxiriga raqam qo'shamiz
      const seen = new Map<string, number>();
      return built.map((r) => {
        if (!r.sku) return r;
        const n = (seen.get(r.sku) ?? 0) + 1;
        seen.set(r.sku, n);
        return n === 1 ? r : { ...r, sku: `${r.sku}-${n}` };
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combinations]);

  useEffect(() => {
    onChange({ options, rows });
  }, [options, rows, onChange]);

  const setValues = (i: number, fn: (vals: string[]) => string[]) => setOptions((o) => o.map((op, j) => (j === i ? { ...op, values: fn(op.values) } : op)));

  function addValues(i: number, raw: string) {
    const vals = raw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (vals.length) setValues(i, (cur) => [...new Set([...cur, ...vals])]);
    setDrafts((d) => ({ ...d, [i]: '' }));
  }

  const toggleValue = (i: number, v: string) => setValues(i, (cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]));

  const patch = (key: string, p: Partial<VariantRow>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const active = rows.filter((r) => r.enabled);
  const usedPresetIds = new Set(options.map((o) => presetFor(o.name)?.id).filter(Boolean));
  const formula = options.filter((o) => o.name.trim() && o.values.length).map((o) => `${o.values.length} ${o.name.trim().toLowerCase()}`);

  const field = 'h-10 w-full rounded-xl bg-ink/[0.05] px-3 text-[15px] text-ink outline-none focus:ring-2 focus:ring-rose/40';

  return (
    <div className="space-y-5">
      {/* 1. Xususiyatlar */}
      <section className="space-y-3">
        <div>
          <p className="text-[16px] font-semibold text-ink">1. {t('vb_step1')}</p>
          <p className="text-[13px] leading-snug text-warm-gray">{t('vb_step1_hint')}</p>
        </div>

        {options.map((op, i) => {
          const preset = presetFor(op.name);
          const suggestions = preset ? preset.values[language] : [];
          const custom = op.values.filter((v) => !suggestions.includes(v));
          return (
            <div key={i} className="rounded-2xl bg-ink/[0.03] p-3.5 ring-1 ring-ink/[0.08]">
              <div className="flex items-center gap-2">
                <input
                  value={op.name}
                  onChange={(e) => setOptions((o) => o.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  placeholder={t('vb_attr_ph')}
                  className="h-10 min-w-0 flex-1 rounded-xl bg-surface px-3 text-[15px] font-semibold text-ink outline-none ring-1 ring-ink/10 focus:ring-rose/50"
                />
                {op.values.length > 0 && <span className="shrink-0 text-[13px] font-medium text-rose">{op.values.length}</span>}
                {options.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOptions((o) => o.filter((_, j) => j !== i))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-warm-gray hover:bg-ink/[0.05]"
                    aria-label={t('vb_remove')}
                  >
                    <X size={18} />
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {suggestions.map((v) => {
                  const on = op.values.includes(v);
                  return (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleValue(i, v)}
                      className={`flex h-9 items-center gap-1 rounded-full px-3.5 text-[14px] font-medium transition ${
                        on ? 'bg-rose text-white' : 'bg-surface text-ink/75 ring-1 ring-ink/10 hover:ring-rose/40'
                      }`}
                    >
                      {on && <Check size={14} strokeWidth={3} />}
                      {v}
                    </button>
                  );
                })}
                {custom.map((v) => (
                  <span key={v} className="flex h-9 items-center gap-1 rounded-full bg-rose pl-3.5 pr-1.5 text-[14px] font-medium text-white">
                    {v}
                    <button
                      type="button"
                      onClick={() => toggleValue(i, v)}
                      className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/20"
                      aria-label={t('vb_remove')}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
                <input
                  value={drafts[i] ?? ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.endsWith(',')) addValues(i, v);
                    else setDrafts((d) => ({ ...d, [i]: v }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addValues(i, drafts[i] ?? '');
                    }
                  }}
                  onBlur={() => addValues(i, drafts[i] ?? '')}
                  placeholder={t('vb_value_ph')}
                  className="h-9 min-w-[150px] flex-1 rounded-full bg-surface px-3.5 text-[14px] text-ink outline-none ring-1 ring-ink/15 placeholder:text-warm-gray focus:ring-rose/50"
                />
              </div>
            </div>
          );
        })}

        {options.length < MAX_OPTIONS && (
          <div className="flex flex-wrap gap-2">
            {PRESETS.filter((p) => !usedPresetIds.has(p.id)).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setOptions((o) => [...o, { name: p.name[language], values: [] }])}
                className="flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.05] px-3.5 text-[14px] font-medium text-ink/70 hover:bg-ink/[0.08]"
              >
                <Plus size={15} /> {p.name[language]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOptions((o) => [...o, { name: '', values: [] }])}
              className="flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.05] px-3.5 text-[14px] font-medium text-ink/70 hover:bg-ink/[0.08]"
            >
              <Plus size={15} /> {t('vb_add_attr')}
            </button>
          </div>
        )}
      </section>

      {/* 2. Variantlar */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="text-[16px] font-semibold text-ink">2. {t('vb_step2')}</p>
          {rows.length > 0 && (
            <p className="text-[13px] text-warm-gray">
              {formula.join(' × ')} = <b className="text-ink">{t('vb_count').replace('{n}', String(active.length))}</b>
            </p>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="rounded-2xl bg-ink/[0.03] px-4 py-6 text-center text-[14px] text-warm-gray ring-1 ring-ink/[0.06]">{t('vb_empty')}</p>
        ) : (
          <div className="overflow-hidden rounded-2xl ring-1 ring-ink/10">
            <div className="space-y-2 border-b border-ink/10 bg-rose/[0.05] px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink/70">
                <Layers size={15} className="text-rose" /> {t('vb_bulk')}
              </p>
              <div className={`grid gap-2 ${showQty ? 'grid-cols-[1fr_1fr_auto]' : 'grid-cols-[1fr_auto]'}`}>
                <input
                  value={bulkPrice}
                  onChange={(e) => setBulkPrice(e.target.value.replace(/\D/g, ''))}
                  placeholder={t('vb_price')}
                  inputMode="numeric"
                  className="h-10 min-w-0 rounded-xl bg-surface px-3 text-[15px] outline-none ring-1 ring-ink/10 focus:ring-rose/50"
                />
                {showQty && <input
                  value={bulkQty}
                  onChange={(e) => setBulkQty(e.target.value.replace(/[^\d.]/g, ''))}
                  placeholder={t('vb_qty')}
                  inputMode="decimal"
                  className="h-10 min-w-0 rounded-xl bg-surface px-3 text-[15px] outline-none ring-1 ring-ink/10 focus:ring-rose/50"
                />}
                <button
                  type="button"
                  disabled={!bulkPrice && !bulkQty}
                  onClick={() =>
                    setRows((r) =>
                      r.map((x) => (x.enabled ? { ...x, ...(bulkPrice ? { salePrice: bulkPrice } : {}), ...(bulkQty ? { quantity: bulkQty } : {}) } : x))
                    )
                  }
                  className="h-10 rounded-xl bg-rose px-4 text-[14px] font-semibold text-white disabled:opacity-40"
                >
                  {t('vb_apply')}
                </button>
              </div>
            </div>

            <div className="max-h-[520px] divide-y divide-ink/[0.06] overflow-y-auto">
              {rows.map((r) => (
                <div key={r.key} className={`px-3.5 py-3 ${r.enabled ? '' : 'bg-ink/[0.02]'}`}>
                  <div className="flex items-center gap-2">
                    <p className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${r.enabled ? 'text-ink' : 'text-ink/35 line-through'}`}>
                      {Object.values(r.attributes).join(' · ')}
                    </p>
                    {!r.enabled && <span className="text-[12px] text-warm-gray">{t('vb_excluded')}</span>}
                    <button
                      type="button"
                      onClick={() => patch(r.key, { enabled: !r.enabled })}
                      className="flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[13px] font-medium text-ink/55 hover:bg-ink/[0.05]"
                    >
                      {r.enabled ? <X size={14} /> : <RotateCcw size={14} />}
                      {r.enabled ? t('vb_exclude') : t('vb_include')}
                    </button>
                  </div>
                  {r.enabled && (
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <label className="block">
                        <span className="mb-0.5 block px-1 text-[11px] text-warm-gray">{t('vb_price')}</span>
                        <input value={r.salePrice} onChange={(e) => patch(r.key, { salePrice: e.target.value.replace(/\D/g, '') })} inputMode="numeric" className={field} />
                      </label>
                      {showQty && (
                        <label className="block">
                          <span className="mb-0.5 block px-1 text-[11px] text-warm-gray">{t('vb_qty')}</span>
                          <input value={r.quantity} onChange={(e) => patch(r.key, { quantity: e.target.value.replace(/[^\d.]/g, '') })} inputMode="decimal" placeholder="0" className={field} />
                        </label>
                      )}
                      <label className="block">
                        <span className="mb-0.5 block px-1 text-[11px] text-warm-gray">{t('vb_barcode')}</span>
                        <span className="relative block">
                          <input value={r.barcode} onChange={(e) => patch(r.key, { barcode: e.target.value })} inputMode="numeric" className={field + ' pr-10'} />
                          <button
                            type="button"
                            onClick={() => setScanFor(r.key)}
                            aria-label="Shtrix-kodni skanerlash"
                            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-warm-gray"
                          >
                            <ScanBarcode size={18} />
                          </button>
                        </span>
                      </label>
                      <label className="block">
                        <span className="mb-0.5 block px-1 text-[11px] text-warm-gray">
                          {t('vb_sku')} <span className="opacity-60">({t('vb_sku_auto')})</span>
                        </span>
                        <input value={r.sku} onChange={(e) => patch(r.key, { sku: e.target.value })} className={field} />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      <BarcodeScannerModal
        open={!!scanFor}
        onClose={() => setScanFor(null)}
        onDetected={(code) => {
          if (scanFor) patch(scanFor, { barcode: code });
          setScanFor(null);
        }}
      />
    </div>
  );
}
