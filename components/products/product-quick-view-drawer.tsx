'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X, ExternalLink, Loader2 } from 'lucide-react';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { listProductImagesAction } from '@/lib/actions/product-images';
import { ProductImageGallery } from '@/components/products/product-image-gallery';
import { ProductStatusBadge } from '@/components/products/product-status-badge';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';

type QuickViewProduct = {
  id: string;
  sku: string;
  name_i18n: { uz?: string };
  sale_price: number;
  cost_price?: number;
  is_active: boolean;
  categories?: { name: string } | null;
  brands?: { name: string } | null;
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

/**
 * Products ro'yxatidan qatorga bosilganda ochiladigan slide-over —
 * to'liq tahrirlash sahifasiga o'tmasdan tezkor ko'rish uchun. Rasm
 * galereyasi MAVJUD `ProductImageGallery` komponentining o'ZI (yangi
 * rasm-boshqaruv logikasi yozilmagan — talab bo'yicha).
 */
export function ProductQuickViewDrawer({
  product,
  stockQuantity,
  onClose,
}: {
  product: QuickViewProduct | null;
  stockQuantity?: number;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [images, setImages] = useState<Awaited<ReturnType<typeof listProductImagesAction>> | null>(null);
  const [isLoadingImages, setIsLoadingImages] = useState(false);
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  const isOpen = !!product;
  useFocusTrap(panelRef, isOpen, onClose);

  useEffect(() => {
    if (!product) {
      setImages(null);
      return;
    }
    setIsLoadingImages(true);
    listProductImagesAction(product.id)
      .then(setImages)
      .catch(() => setImages([]))
      .finally(() => setIsLoadingImages(false));
  }, [product]);

  if (!product) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink/40 animate-fade-in" onClick={onClose} aria-hidden="true" />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${product.name_i18n?.uz ?? product.sku} — ${t('quick_view')}`}
        className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface p-6 shadow-xl animate-slide-up"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-medium text-ink">
              {product.name_i18n?.uz ?? '—'}
            </h2>
            <p className="font-data text-sm text-warm-gray">{product.sku}</p>
          </div>
          <button
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-ink/5"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mb-6">
          {isLoadingImages ? (
            <div className="flex h-40 items-center justify-center text-warm-gray">
              <Loader2 size={20} className="animate-spin" />
            </div>
          ) : (
            <ProductImageGallery productId={product.id} initialImages={images ?? []} />
          )}
        </div>

        <dl className="space-y-3 text-sm">
          <Row label={t('status')}>
            <ProductStatusBadge isActive={product.is_active} />
          </Row>
          <Row label={t('category')} value={product.categories?.name ?? '—'} />
          <Row label={t('brand')} value={product.brands?.name ?? '—'} />
          <Row label={t('sale_price')} value={`${formatNumber(Number(product.sale_price))} ${t('som')}`} mono />
          {stockQuantity !== undefined && (
            <Row label={t('stock_col')} value={formatNumber(stockQuantity)} mono />
          )}
        </dl>

        <div className="mt-6 border-t border-ink/10 pt-4">
          <Link href={`/products/${product.id}/edit`}>
            <Button className="w-full">
              <ExternalLink size={15} className="mr-1.5" />
              {t('full_edit_page')}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono, children }: { label: string; value?: string; mono?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-warm-gray">{label}</dt>
      <dd className={mono ? 'font-data font-medium text-ink' : 'font-medium text-ink'}>
        {children ?? value}
      </dd>
    </div>
  );
}
