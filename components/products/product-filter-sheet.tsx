'use client';

import { usePerms } from '@/lib/auth/perms-context';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { matchesQuery } from '@/lib/search';

export type ProductFilters = {
  warehouseId: string;
  sku: string;
  category: string; // nom bo'yicha (mavjud ro'yxat shu tarzda filtrlaydi)
  supplierId: string;
  brand: string;
  costMin?: number;
  costMax?: number;
  saleMin?: number;
  saleMax?: number;
  wholesaleMin?: number;
  wholesaleMax?: number;
  status: 'all' | 'active' | 'inactive' | 'out' | 'original';
  weighted: 'all' | 'yes' | 'no';
  sort: 'newest' | 'name' | 'sku' | 'price_asc' | 'price_desc';
};

export const EMPTY_PRODUCT_FILTERS: ProductFilters = {
  warehouseId: '',
  sku: '',
  category: '',
  supplierId: '',
  brand: '',
  status: 'all',
  weighted: 'all',
  sort: 'newest',
};

export function countProductFilters(f: ProductFilters): number {
  return (
    [f.warehouseId, f.sku, f.category, f.supplierId, f.brand].filter(Boolean).length +
    (f.costMin !== undefined || f.costMax !== undefined ? 1 : 0) +
    (f.saleMin !== undefined || f.saleMax !== undefined ? 1 : 0) +
    (f.wholesaleMin !== undefined || f.wholesaleMax !== undefined ? 1 : 0) +
    (f.status !== 'all' ? 1 : 0) +
    (f.weighted !== 'all' ? 1 : 0)
  );
}

type Opt = { id: string; label: string };
type PickerKind = 'warehouse' | 'category' | 'supplier' | 'brand' | 'sort';

/**
 * Katalog filtri (Billz uslubida): to'liq ekranli varaq —
 * Do'kon, Artikul, Kategoriya, Yetkazib beruvchi, Brend, narx oraliqlari,
 * holat va og'irlik bo'yicha. "Tanlash" bosilsa ro'yxat (qidiruv bilan) ochiladi.
 */
export function ProductFilterSheet({
  value,
  options,
  onClose,
  onApply,
}: {
  value: ProductFilters;
  options: { warehouses: Opt[]; categories: Opt[]; suppliers: Opt[]; brands: Opt[] };
  onClose: () => void;
  onApply: (f: ProductFilters) => void;
}) {
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();
  const [f, setF] = useState<ProductFilters>(value);
  const [picker, setPicker] = useState<PickerKind | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');

  const set = <K extends keyof ProductFilters>(k: K, v: ProductFilters[K]) => setF((p) => ({ ...p, [k]: v }));
  const dirty = countProductFilters(f) > 0;

  const pickers: Record<
    PickerKind,
    { title: string; field: 'warehouseId' | 'category' | 'supplierId' | 'brand' | 'sort'; items: Opt[]; noAll?: boolean }
  > = {
    sort: {
      title: t('sort'),
      field: 'sort',
      noAll: true,
      items: [
        { id: 'newest', label: t('sort_newest') },
        { id: 'name', label: t('sort_name') },
        { id: 'sku', label: 'SKU' },
        { id: 'price_asc', label: t('sort_price_asc') },
        { id: 'price_desc', label: t('sort_price_desc') },
      ],
    },
    warehouse: { title: t('tx_store'), field: 'warehouseId', items: options.warehouses },
    category: { title: t('category'), field: 'category', items: options.categories },
    supplier: { title: t('pf_supplier'), field: 'supplierId', items: options.suppliers },
    brand: { title: t('brand'), field: 'brand', items: options.brands },
  };

  const labelFor = (kind: PickerKind) => {
    const p = pickers[kind];
    const v = f[p.field] as string;
    return v ? (p.items.find((i) => i.id === v)?.label ?? v) : null;
  };

  const current = picker ? pickers[picker] : null;
  const pickerItems = current
    ? current.items.filter((i) => matchesQuery(pickerSearch, i.label))
    : [];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-porcelain animate-fade-in md:inset-y-0 md:left-auto md:w-[440px] md:shadow-2xl">
      <div className="flex shrink-0 items-center rounded-b-3xl bg-surface px-2 py-3 shadow-sm">
        <button
          type="button"
          onClick={() => (picker ? (setPicker(null), setPickerSearch('')) : onClose())}
          aria-label={t('back')}
          className="flex h-11 w-11 items-center justify-center text-rose"
        >
          <ChevronLeft size={28} />
        </button>
        <p className="flex-1 pr-11 text-center text-[17px] font-semibold text-ink">
          {current ? current.title : t('tx_filters')}
        </p>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain py-3">
        {current ? (
          <>
            {current.items.length > 6 && (
            <div className="mx-0 flex items-center gap-2 rounded-2xl bg-surface px-4">
              <Search size={18} className="text-warm-gray" />
              <input type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder={t('search')}
                className="w-full bg-transparent py-3.5 text-[16px] text-ink outline-none placeholder:text-warm-gray"
              />
            </div>
            )}
            <div className="overflow-hidden rounded-3xl bg-surface">
              {[...(current.noAll ? [] : [{ id: '', label: t('tx_all') }]), ...pickerItems].map((it) => (
                <button
                  key={it.id || '__all'}
                  type="button"
                  onClick={() => {
                    setF((p) => ({ ...p, [current.field]: it.id }));
                    setPicker(null);
                    setPickerSearch('');
                  }}
                  className="flex w-full items-center justify-between border-b border-ink/[0.06] px-5 py-4 text-left text-[16px] text-ink last:border-0"
                >
                  <span className="truncate">{it.label}</span>
                  {f[current.field] === it.id && <span className="text-lg text-rose">✓</span>}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <PickerRow title={t('sort')} value={labelFor('sort')} onClick={() => setPicker('sort')} />
            <PickerRow title={t('tx_store')} value={labelFor('warehouse')} onClick={() => setPicker('warehouse')} />

            <div className="flex items-center justify-between gap-3 rounded-3xl bg-surface px-5 py-4">
              <span className="text-[17px] font-semibold text-ink">{t('pf_sku')}</span>
              <input
                value={f.sku}
                onChange={(e) => set('sku', e.target.value)}
                placeholder={t('tx_choose')}
                className="w-1/2 rounded-xl bg-ink/[0.05] px-3 py-2.5 text-right text-[15px] text-ink outline-none placeholder:text-rose focus:ring-2 focus:ring-rose/40"
              />
            </div>

            <PickerRow title={t('category')} value={labelFor('category')} onClick={() => setPicker('category')} />
            <PickerRow title={t('pf_supplier')} value={labelFor('supplier')} onClick={() => setPicker('supplier')} />
            <PickerRow title={t('brand')} value={labelFor('brand')} onClick={() => setPicker('brand')} />

{canSeeCost && (<RangeCard
              title={`${t('pf_cost_price')} (UZS)`}
              min={f.costMin}
              max={f.costMax}
              onChange={(a, b) => setF((p) => ({ ...p, costMin: a, costMax: b }))}
            />)}
            <RangeCard
              title={`${t('pf_sale_price')} (UZS)`}
              min={f.saleMin}
              max={f.saleMax}
              onChange={(a, b) => setF((p) => ({ ...p, saleMin: a, saleMax: b }))}
            />
            <RangeCard
              title={`${t('pf_wholesale_price')} (UZS)`}
              min={f.wholesaleMin}
              max={f.wholesaleMax}
              onChange={(a, b) => setF((p) => ({ ...p, wholesaleMin: a, wholesaleMax: b }))}
            />

            <Segmented
              title={t('status')}
              value={f.status}
              onChange={(v) => set('status', v as ProductFilters['status'])}
              onReset={() => set('status', 'all')}
              options={[
                { id: 'active', label: t('active') },
                { id: 'out', label: t('status_out') },
                { id: 'inactive', label: t('inactive') },
              ]}
            />
            <Segmented
              title={t('pf_weighted')}
              value={f.weighted}
              onChange={(v) => set('weighted', v as ProductFilters['weighted'])}
              onReset={() => set('weighted', 'all')}
              options={[
                { id: 'yes', label: t('pf_yes') },
                { id: 'no', label: t('pf_no') },
              ]}
            />
          </>
        )}
      </div>

      {!current && (
        <div
          className="flex shrink-0 gap-3 rounded-t-3xl bg-surface px-4 pt-4 shadow-[0_-4px_16px_rgba(0,0,0,0.04)]"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={!dirty}
            onClick={() => onApply(EMPTY_PRODUCT_FILTERS)}
            className="h-[52px] flex-1 rounded-2xl bg-ink/[0.05] text-[16px] font-semibold text-ink/70 disabled:text-ink/30"
          >
            {t('tx_reset_all')}
          </button>
          <button
            type="button"
            onClick={() => onApply(f)}
            className="h-[52px] flex-1 rounded-2xl bg-rose text-[16px] font-semibold text-white"
          >
            {t('apply_button')}
          </button>
        </div>
      )}
    </div>
  );
}

function PickerRow({ title, value, onClick }: { title: string; value: string | null; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-3xl bg-surface px-5 py-6 text-left"
    >
      <span className="text-[17px] font-semibold text-ink">{title}</span>
      <span className="flex min-w-0 items-center gap-1 text-[16px] text-rose">
        <span className="truncate">{value ?? t('tx_choose')}</span>
        <ChevronRight size={20} className="shrink-0" />
      </span>
    </button>
  );
}

function RangeCard({
  title,
  min,
  max,
  onChange,
}: {
  title: string;
  min?: number;
  max?: number;
  onChange: (min?: number, max?: number) => void;
}) {
  const { t } = useTranslation();
  const parse = (v: string) => {
    const d = v.replace(/\D/g, '');
    return d ? Number(d) : undefined;
  };
  const show = (n?: number) => (n === undefined ? '' : n.toLocaleString('ru-RU'));
  return (
    <div className="rounded-3xl bg-surface pb-5">
      <p className="border-b border-ink/[0.06] px-5 py-5 text-[17px] font-semibold text-ink">{title}</p>
      <div className="flex gap-3 px-5 pt-4">
        <input
          inputMode="numeric"
          value={show(min)}
          onChange={(e) => onChange(parse(e.target.value), max)}
          placeholder={t('tx_from')}
          className="w-full rounded-2xl bg-ink/[0.05] px-4 py-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/40"
        />
        <input
          inputMode="numeric"
          value={show(max)}
          onChange={(e) => onChange(min, parse(e.target.value))}
          placeholder={t('tx_to')}
          className="w-full rounded-2xl bg-ink/[0.05] px-4 py-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/40"
        />
      </div>
    </div>
  );
}

function Segmented({
  title,
  value,
  options,
  onChange,
  onReset,
}: {
  title: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (v: string) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="rounded-3xl bg-surface pb-5">
      <div className="flex items-center justify-between border-b border-ink/[0.06] px-5 py-5">
        <span className="text-[17px] font-semibold text-ink">{title}</span>
        <button
          type="button"
          onClick={onReset}
          disabled={value === 'all'}
          className="text-[15px] text-warm-gray disabled:opacity-40"
        >
          {t('pf_reset')}
        </button>
      </div>
      <div className="mx-5 mt-4 flex rounded-full bg-ink/[0.06] p-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            className={`h-11 flex-1 rounded-full text-[15px] font-medium transition-colors ${
              value === o.id ? 'bg-surface text-ink shadow-sm' : 'text-ink/70'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
