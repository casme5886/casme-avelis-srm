'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronRight, History, ImageOff, Pencil, Plus } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatNumber } from '@/lib/utils/format';
import { ProductPhotoViewer } from '@/components/products/product-photo-viewer';
import { QuickReceiveSheet } from '@/components/products/quick-receive-sheet';

type Detail = {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  unit: string;
  salePrice: number;
  wholesalePrice: number;
  costPrice: number;
  freePrice: boolean;
  isWeighted: boolean;
  isMarked: boolean;
  brand: string | null;
  category: string | null;
  supplier: string | null;
  description: string;
};

const card = 'overflow-hidden rounded-[28px] bg-surface';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className={card}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between border-b border-ink/[0.06] px-5 py-5 text-left"
      >
        <h2 className="text-[24px] font-bold text-ink">{title}</h2>
        <ChevronDown size={26} className={`text-warm-gray transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-ink/[0.06] px-5 py-4 last:border-b-0">
      <span className="text-[17px] text-warm-gray">{label}</span>
      <span className="text-right text-[17px] text-ink/85">{value}</span>
    </div>
  );
}

export function ProductDetailView({
  product: p,
  images,
  stock,
  canEdit,
  canReceive,
  showCost,
  warehouses,
}: {
  product: Detail;
  images: { thumb: string; full: string }[];
  stock: { store: string; total: number; reserved: number }[];
  canEdit: boolean;
  canReceive: boolean;
  showCost: boolean;
  warehouses?: { id: string; name: string }[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const pieces = t('unit_pieces');
  const unitKey = `unit_${p.unit}` as TranslationKey;
  const unitLabel = t(unitKey) === unitKey ? p.unit : t(unitKey);
  const money = (n: number) => `${formatNumber(n)} UZS`;

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-8 sm:mx-auto sm:mt-0 sm:max-w-2xl">
      {/* Sarlavha: ‹ Mahsulot  (✎) */}
      <div data-own-header className="rounded-b-[24px] bg-surface px-2 pb-2 sm:rounded-[24px]" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}>
        <div className="relative flex h-14 items-center justify-center">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push('/products'))}
            aria-label={t('back')}
            className="absolute left-0 flex h-12 w-12 items-center justify-center text-rose"
          >
            <ChevronLeft size={32} />
          </button>
          <p className="text-[20px] font-semibold text-ink">{t('pd_title')}</p>
          {canEdit && (
            <Link
              href={`/products/${p.id}/edit`}
              aria-label={t('pd_edit')}
              className="absolute right-1 flex h-12 w-12 items-center justify-center text-rose"
            >
              <Pencil size={22} />
            </Link>
          )}
        </div>
      </div>

      {/* Nom, narx, rasmlar, tarix */}
      <section className={card}>
        <div className="border-b border-ink/[0.06] px-5 py-5">
          <h1 className="text-[26px] font-bold leading-tight text-ink">{p.name}</h1>
          <p className="mt-1 font-data text-[22px] font-semibold text-rose">{money(p.salePrice)}</p>
        </div>
        <div className="flex gap-2.5 overflow-x-auto border-b border-ink/[0.06] px-5 py-4">
          {images.length === 0 ? (
            <div className="flex h-24 w-24 items-center justify-center rounded-[22px] bg-ink/5 text-warm-gray">
              <ImageOff size={26} />
            </div>
          ) : (
            images.map((img, i) => (
              <button
                key={img.full}
                type="button"
                onClick={() => setViewerAt(i)}
                className="h-24 w-24 shrink-0 overflow-hidden rounded-[22px] border border-ink/10"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.thumb} alt="" className="h-full w-full object-cover" />
              </button>
            ))
          )}
        </div>
        <div className="p-4">
          <Link
            href={`/products/${p.id}/history`}
            className="flex h-16 items-center gap-3 rounded-2xl bg-ink/[0.05] px-5 text-[18px] font-semibold text-ink/80"
          >
            <History size={24} className="text-rose" />
            <span className="flex-1">{t('pd_history')}</span>
            <ChevronRight size={22} className="text-warm-gray" />
          </Link>
        </div>
      </section>

      <Section title={t('pd_stock')}>
        <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2 border-b border-ink/[0.06] px-5 py-4 text-[13px] font-semibold uppercase tracking-wide text-warm-gray">
          <span>{t('pd_store')}</span>
          <span>{t('pd_active')}</span>
          <span>{t('pd_reserved')}</span>
        </div>
        {stock.length === 0 ? (
          <p className="px-5 py-5 text-[16px] text-warm-gray">{t('pd_no_stock')}</p>
        ) : (
          stock.map((s, i) => (
            <div key={i} className="grid grid-cols-[1.4fr_1fr_1fr] gap-2 border-b border-ink/[0.06] px-5 py-4 text-[17px] last:border-b-0">
              <span className="text-ink/85">{s.store}</span>
              <span className="font-data text-ink">
                {formatNumber(s.total - s.reserved)} <span className="text-warm-gray">{pieces}</span>
              </span>
              <span className="font-data text-ink">
                {formatNumber(s.reserved)} <span className="text-warm-gray">{pieces}</span>
              </span>
            </div>
          ))
        )}
      </Section>

      <Section title={t('pd_prices')}>
        <Row label={t('pd_wholesale')} value={<span className="font-data">{money(p.wholesalePrice)}</span>} />
        {showCost && <Row label={t('pd_cost')} value={<span className="font-data">{money(p.costPrice)}</span>} />}
        <Row label={t('pd_free_price')} value={p.freePrice ? t('pd_on') : t('pd_off')} />
      </Section>

      <Section title={t('pd_specs')}>
        <Row label={t('pd_sku')} value={<span className="font-data">{p.sku}</span>} />
        <Row label={t('pd_barcode')} value={<span className="font-data">{p.barcode || '—'}</span>} />
        <Row label={t('pd_unit')} value={unitLabel} />
        <Row label={t('pd_weighted')} value={p.isWeighted ? t('pd_yes') : t('pd_no')} />
        <Row label={t('pd_marked')} value={p.isMarked ? t('pd_yes') : t('pd_no')} />
        <Row label={t('pd_brand')} value={p.brand || '—'} />
        <Row label={t('pd_supplier')} value={p.supplier || '—'} />
        <Row label={t('pd_category')} value={p.category || '—'} />
        <Row label={t('pd_description')} value={p.description || '—'} />
      </Section>

      {(canEdit || canReceive) && (
        <>
          {/* Telefonda pastda (menyu ustida) qotib turadigan ikki tugma */}
          <div className="h-24 md:hidden" />
          <div
            className="fixed inset-x-0 z-30 flex gap-2.5 px-3 md:static md:px-0"
            style={{ bottom: 'calc(5.25rem + max(env(safe-area-inset-bottom), 30px))' }}
          >
            {canReceive && (
              <button
                type="button"
                onClick={() => setReceiveOpen(true)}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-surface text-[17px] font-semibold text-rose shadow-[0_6px_20px_rgba(0,0,0,0.10)] active:scale-[0.98]"
              >
                <Plus size={21} /> {t('qr_title')}
              </button>
            )}
            {canEdit && (
              <Link
                href={`/products/${p.id}/edit`}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,0.12)] active:scale-[0.98]"
              >
                <Pencil size={19} /> {t('pd_edit')}
              </Link>
            )}
          </div>
        </>
      )}

      {canReceive && (
        <QuickReceiveSheet
          open={receiveOpen}
          onClose={() => setReceiveOpen(false)}
          productId={p.id}
          productName={p.name}
          currentStock={stock.reduce((a, s) => a + s.total, 0)}
          currentCost={p.costPrice}
          showCost={showCost}
          warehouses={warehouses}
        />
      )}

      {viewerAt !== null && (
        <ProductPhotoViewer
          images={images.map((i) => i.full)}
          startIndex={viewerAt}
          title={p.name}
          price={money(p.salePrice)}
          meta={[p.sku, p.barcode].filter(Boolean).join(' / ')}
          onClose={() => setViewerAt(null)}
        />
      )}
    </div>
  );
}
