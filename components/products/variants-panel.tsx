'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Layers, Plus, ChevronRight } from 'lucide-react';
import { addVariantAction } from '@/lib/actions/products';
import { useToast } from '@/lib/hooks/use-toast';
import { formatNumber } from '@/lib/utils/format';

type Variant = { id: string; sku: string; barcode: string | null; salePrice: number; attributes: Record<string, string>; stock: number; isActive: boolean };

export function VariantsPanel({
  parentId,
  options,
  variants,
  basePrice,
  canManage,
  parentName,
}: {
  parentId: string;
  options: { name: string; values: string[] }[];
  variants: Variant[];
  basePrice: number;
  canManage: boolean;
  parentName?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState(false);
  const optionNames = options.length ? options.map((o) => o.name) : [...new Set(variants.flatMap((v) => Object.keys(v.attributes)))];
  const [attrs, setAttrs] = useState<Record<string, string>>({});
  const [price, setPrice] = useState(String(Math.round(basePrice)));
  const [barcode, setBarcode] = useState('');
  const total = variants.reduce((s, v) => s + v.stock, 0);

  return (
    <section className="overflow-hidden rounded-3xl border border-ink/10 bg-surface">
      <div className="flex items-center gap-3 border-b border-ink/10 px-5 py-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose/[0.12] text-rose">
          <Layers size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold text-ink">{t('vb_title')} · {variants.length}</p>
          <p className="text-[13px] text-warm-gray">
            {t('vb_total_stock')}: {formatNumber(total)} · {optionNames.join(' × ')}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="flex h-10 items-center gap-1.5 rounded-full bg-rose px-4 text-[14px] font-semibold text-white"
          >
            <Plus size={17} /> {t('vb_add_one')}
          </button>
        )}
      </div>

      {adding && (
        <div className="space-y-2.5 border-b border-ink/10 bg-ink/[0.02] p-4">
          <div className="grid grid-cols-2 gap-2.5">
            {optionNames.map((n) => {
              const vals = options.find((o) => o.name === n)?.values ?? [];
              return (
                <label key={n} className="block">
                  <span className="mb-1 block text-[12px] font-medium uppercase tracking-wide text-warm-gray">{n}</span>
                  <input
                    list={`opt-${n}`}
                    value={attrs[n] ?? ''}
                    onChange={(e) => setAttrs({ ...attrs, [n]: e.target.value })}
                    className="h-11 w-full rounded-xl bg-surface px-3 text-[15px] outline-none ring-1 ring-ink/10 focus:ring-rose/50"
                  />
                  <datalist id={`opt-${n}`}>
                    {vals.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </label>
              );
            })}
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium uppercase tracking-wide text-warm-gray">{t('vb_price')}</span>
              <input value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className="h-11 w-full rounded-xl bg-surface px-3 text-[15px] outline-none ring-1 ring-ink/10 focus:ring-rose/50" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium uppercase tracking-wide text-warm-gray">{t('vb_barcode')}</span>
              <input value={barcode} onChange={(e) => setBarcode(e.target.value)} className="h-11 w-full rounded-xl bg-surface px-3 text-[15px] outline-none ring-1 ring-ink/10 focus:ring-rose/50" />
            </label>
          </div>
          <button
            type="button"
            disabled={pending || optionNames.some((n) => !attrs[n]?.trim())}
            onClick={() =>
              start(async () => {
                const r = await addVariantAction({ parentId, attributes: attrs, barcode, salePrice: Number(price) || basePrice });
                if (r.error) showToast(r.error, 'error');
                else {
                  showToast(t('vb_added'), 'success');
                  setAttrs({});
                  setBarcode('');
                  setAdding(false);
                  router.refresh();
                }
              })
            }
            className="h-11 w-full rounded-xl bg-rose text-[15px] font-semibold text-white disabled:opacity-40"
          >
            {t('vb_add')}
          </button>
          <p className="text-[12px] text-warm-gray">{t('vb_stock_note')}</p>
        </div>
      )}

      <ul className="divide-y divide-ink/[0.06]">
        {variants.map((v) => (
          <li key={v.id}>
            <Link href={`/products/${v.id}/edit`} className="flex items-center gap-3 px-5 py-3 hover:bg-ink/[0.02]">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {Object.values(v.attributes).map((a) => (
                  <span key={a} className="rounded-md bg-ink/[0.06] px-2 py-0.5 text-[13px] font-semibold text-ink">
                    {a}
                  </span>
                ))}
                <span className="truncate text-[12px] text-warm-gray">{v.barcode || v.sku}</span>
              </div>
              <span className="text-[14px] font-semibold text-rose">{formatNumber(v.salePrice)}</span>
              <span className={`w-14 text-right text-[14px] font-semibold ${v.stock > 0 ? 'text-ink' : 'text-danger'}`}>{formatNumber(v.stock)}</span>
              <ChevronRight size={16} className="text-ink/30" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
