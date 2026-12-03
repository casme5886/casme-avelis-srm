import { getOrderByIdAction, listSaleEditsAction } from '@/lib/actions/orders';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listEnabledPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { getCompanySettingsAction, getStorePageUrlAction } from '@/lib/actions/admin';
import { OrderDetailBody } from '@/components/orders/order-detail-body';
import { redirect } from 'next/navigation';

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [order, user, paymentMethods, companySettings, saleEdits] = await Promise.all([
    getOrderByIdAction(id),
    getCurrentUser(),
    listEnabledPaymentMethodsAction(),
    getCompanySettingsAction().catch(() => null),
    listSaleEditsAction(id).catch(() => []),
  ]);

  if (!user) redirect('/login');

  const productIds = (order.order_items ?? []).map((item: any) => item.product_id);
  const coverImages = await getCoverImagesForProductsAction(productIds);

  // Chekdagi QR: alohida matn kiritilmagan bo'lsa — do'kon sahifasi (Linktree'ga o'xshash).
  const storePageUrl = await getStorePageUrlAction().catch(() => null);

  return (
    <OrderDetailBody
      order={order}
      saleEdits={saleEdits}
      userRole={user.role}
      paymentMethods={paymentMethods}
      coverImages={coverImages}
      cashierNameFallback={user.fullName}
      company={{
        name: companySettings?.company_name ?? null,
        address: companySettings?.company_address ?? null,
        phone: companySettings?.company_phone ?? null,
        taxId: companySettings?.tax_id ?? null,
        legalEntityInfo: companySettings?.legal_entity_info ?? null,
        qrContent: companySettings?.receipt_qr_content || storePageUrl || null,
        footerText: companySettings?.receipt_footer_text ?? null,
      }}
    />
  );
}
