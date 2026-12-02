'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import type { ProductHistoryEvent } from '@/lib/actions/products';
import { formatNumber } from '@/lib/utils/format';

const KIND_KEY: Record<ProductHistoryEvent['kind'], TranslationKey> = {
  receive: 'ph_receive',
  sale: 'sale_word',
  return: 'sd_return',
  defect: 'ph_defect',
  inventory: 'ph_inventory',
  transfer: 'ph_transfer',
  out: 'ph_out',
  price: 'ph_price',
  edit: 'ph_edit',
};

const FIELD_KEY: Record<string, TranslationKey> = {
  sale_price: 'pd_sale_price',
  cost_price: 'pd_cost',
  wholesale_price: 'pd_wholesale',
  name_i18n: 'ph_f_name',
  category_id: 'pd_category',
  brand_id: 'pd_brand',
  unit: 'pd_unit',
  free_price: 'pd_free_price',
  is_weighted: 'pd_weighted',
  has_serial_tracking: 'pd_marked',
  primary_supplier_id: 'pd_supplier',
  description_i18n: 'pd_description',
  is_active: 'ph_f_active',
};

function fmt(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return formatNumber(v);
  if (typeof v === 'boolean') return v ? '✓' : '✗';
  if (typeof v === 'object') return String((v as any).uz ?? '…');
  if (!Number.isNaN(Number(v)) && String(v).trim() !== '') return formatNumber(Number(v));
  if (/^[0-9a-f-]{36}$/.test(String(v))) return '…';
  return String(v);
}

export function ProductHistoryView({
  productId,
  productName,
  events,
}: {
  productId: string;
  productName: string;
  events: ProductHistoryEvent[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [store, setStore] = useState<string | null>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  const stores = useMemo(() => {
    const m = new Map<string, string>();
    events.forEach((e) => e.warehouseId && e.store && m.set(e.warehouseId, e.store));
    return [...m.entries()];
  }, [events]);

  const groups = useMemo(() => {
    const list = store ? events.filter((e) => e.warehouseId === store || !e.warehouseId) : events;
    const g = new Map<string, ProductHistoryEvent[]>();
    for (const e of list) {
      const d = new Date(e.at).toLocaleDateString('ru-RU');
      if (!g.has(d)) g.set(d, []);
      g.get(d)!.push(e);
    }
    return [...g.entries()];
  }, [events, store]);

  const chip = (active: boolean) =>
    `h-10 shrink-0 rounded-full border px-4 text-[15px] ${active ? 'border-rose bg-rose/[0.08] font-semibold text-rose' : 'border-ink/10 text-ink/75'}`;

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-10 sm:mx-auto sm:mt-0 sm:max-w-2xl">
      <div data-own-header className="rounded-b-[24px] bg-surface px-2 pb-2 sm:rounded-[24px]" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}>
        <div className="relative flex min-h-14 items-center justify-center">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push(`/products/${productId}`))}
            aria-label={t('back')}
            className="absolute left-0 flex h-12 w-12 items-center justify-center text-rose"
          >
            <ChevronLeft size={32} />
          </button>
          <div className="max-w-[70%] text-center">
            <p className="text-[20px] font-semibold text-ink">{t('ph_title')}</p>
            <p className="truncate text-[13px] text-warm-gray">{productName}</p>
          </div>
        </div>
      </div>

      {stores.length > 0 && (
        <div className="flex gap-2 overflow-x-auto rounded-[24px] bg-surface p-3">
          <button type="button" className={chip(store === null)} onClick={() => setStore(null)}>
            {t('ph_all_stores')}
          </button>
          {stores.map(([id, name]) => (
            <button key={id} type="button" className={chip(store === id)} onClick={() => setStore(id)}>
              {name}
            </button>
          ))}
        </div>
      )}

      {groups.length === 0 && <p className="rounded-[24px] bg-surface px-5 py-8 text-center text-[16px] text-warm-gray">{t('ph_empty')}</p>}

      {groups.map(([day, list]) => (
        <section key={day} className="overflow-hidden rounded-[28px] bg-surface">
          <button
            type="button"
            onClick={() => setClosed((c) => ({ ...c, [day]: !c[day] }))}
            className="flex w-full items-center justify-between border-b border-ink/[0.06] px-5 py-5"
          >
            <span className="font-data text-[20px] font-bold text-ink">{day}</span>
            <ChevronDown size={24} className={`text-warm-gray transition-transform ${closed[day] ? '' : 'rotate-180'}`} />
          </button>
          {!closed[day] &&
            list.map((e) => {
              const time = new Date(e.at).toLocaleTimeString('ru-RU');
              const title = `${t(KIND_KEY[e.kind])}${e.orderNumber ? ` #${e.orderNumber}` : ''}`;
              const titleEl =
                e.orderId && (e.kind === 'sale' || e.kind === 'return') ? (
                  <Link href={`/orders/${e.orderId}`} className="text-[17px] font-medium text-rose">
                    {title}
                  </Link>
                ) : (
                  <span className={`text-[17px] font-medium ${e.kind === 'edit' || e.kind === 'price' ? 'text-amber' : 'text-rose'}`}>{title}</span>
                );
              return (
                <div key={e.id} className="border-b border-ink/[0.06] px-5 py-4 last:border-b-0">
                  <div className="flex items-start justify-between gap-3">
                    {titleEl}
                    <span className="font-data text-[15px] text-warm-gray">{time}</span>
                  </div>
                  <div className="mt-1 flex items-start justify-between gap-3 text-[15px]">
                    <span className="text-warm-gray">
                      {e.qty !== null ? (
                        <>
                          {t('ph_qty')}:{' '}
                          <span className={`font-data font-semibold ${e.qty > 0 ? 'text-sage' : 'text-ink/80'}`}>
                            {e.qty > 0 ? '+' : ''}
                            {formatNumber(e.qty)}
                          </span>
                        </>
                      ) : (
                        e.by ?? ''
                      )}
                    </span>
                    <span className="text-right text-ink/75">{e.store ?? (e.qty !== null ? e.by ?? '' : '')}</span>
                  </div>
                  {e.detail && (
                    <ul className="mt-1.5 space-y-0.5 text-[14px] text-ink/75">
                      {Object.entries(e.detail).map(([k, v]) => (
                        <li key={k}>
                          {FIELD_KEY[k] ? t(FIELD_KEY[k]) : k}: <span className="text-warm-gray line-through">{fmt(v.old)}</span> →{' '}
                          <span className="font-medium">{fmt(v.new)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {e.qty !== null && e.by && e.store && <p className="mt-0.5 text-[13px] text-warm-gray">{e.by}</p>}
                </div>
              );
            })}
        </section>
      ))}
    </div>
  );
}
