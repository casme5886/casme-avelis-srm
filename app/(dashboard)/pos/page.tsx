import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getOpenShiftForTillAction, getFrequentlySoldProductIdsAction } from '@/lib/actions/pos';
import { listProductsAction, listCategoriesAction, listBrandsAction } from '@/lib/actions/products';
import { getCoverImagesForProductsAction } from '@/lib/actions/product-images';
import { listEnabledPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { getCompanySettingsAction } from '@/lib/actions/admin';
import { PosClient } from '@/components/pos/pos-client';
import { NoTillCard } from '@/components/pos/no-till-card';

export default async function PosPage() {
  const user = await getCurrentUser();

  if (!user?.tillId) {
    return <NoTillCard />;
  }

  const [openShift, products, paymentMethods, companySettings, categories, brands, frequentProductIds] =
    await Promise.all([
      getOpenShiftForTillAction(user.tillId),
      listProductsAction(),
      listEnabledPaymentMethodsAction(),
      getCompanySettingsAction().catch(() => null),
      listCategoriesAction().catch(() => []),
      listBrandsAction().catch(() => []),
      getFrequentlySoldProductIdsAction().catch(() => []),
    ]);

  const activeProducts = products.filter((p: any) => p.is_active);
  const coverImages = await getCoverImagesForProductsAction(activeProducts.map((p: any) => p.id));

  return (
    <PosClient
      tillId={user.tillId}
      initialShift={openShift}
      products={activeProducts.map((p: any) => ({
        ...p,
        coverImageUrl: coverImages[p.id]?.url ?? null,
      }))}
      paymentMethods={paymentMethods}
      cashierName={user.fullName}
      brands={brands}
      categories={categories}
      frequentProductIds={frequentProductIds}
      company={{
        name: companySettings?.company_name ?? null,
        address: companySettings?.company_address ?? null,
        phone: companySettings?.company_phone ?? null,
        taxId: companySettings?.tax_id ?? null,
        legalEntityInfo: companySettings?.legal_entity_info ?? null,
        qrContent: companySettings?.receipt_qr_content ?? null,
        footerText: companySettings?.receipt_footer_text ?? null,
      }}
    />
  );
}
