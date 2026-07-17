'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ProductImageGallery } from '@/components/products/product-image-gallery';
import { useTranslation } from '@/lib/i18n/language-context';

export function ProductEditHeader({
  name,
  sku,
  productId,
  images,
}: {
  name: string;
  sku: string;
  productId: string;
  images: any[];
}) {
  const { t } = useTranslation();

  return (
    <>
      <div>
        <h1 className="font-display text-2xl font-medium">{name}</h1>
        <p className="font-data text-sm text-warm-gray">{sku}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('images_title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProductImageGallery productId={productId} initialImages={images} />
        </CardContent>
      </Card>
    </>
  );
}
