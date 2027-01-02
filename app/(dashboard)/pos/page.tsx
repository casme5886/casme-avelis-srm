import { getCurrentUser } from '@/lib/auth/get-current-user';
import { getOpenShiftForTillAction, getFrequentlySoldProductIdsAction } from '@/lib/actions/pos';
import { listProductsAction, listCategoriesAction, listBrandsAction } from '@/lib/actions/products';
import { getAllCoverImagesAction } from '@/lib/actions/product-images';
import { listEnabledPaymentMethodsAction } from '@/lib/actions/payment-methods';
import { getCompanySettingsAction, getStorePageUrlAction } from '@/lib/actions/admin';
import { PosClient } from '@/components/pos/pos-client';
import { NoTillCard } from '@/components/pos/no-till-card';
import { TillPicker, POS_TILL_COOKIE } from '@/components/pos/till-picker';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { tillsEnabled, ensurePersonalTill } from '@/lib/pos/personal-till';

export default async function PosPage() {
  const user = await getCurrentUser();

  if (!user) return <NoTillCard />;

  // Kassir — o'ziga biriktirilgan kassada. Admin/menejer kassaga biriktirilmagan
  // bo'lsa, istalgan (o'z filialidagi) kassani tanlab sotuv qila oladi.
  let tillId: string | null = user.tillId;
  if (!(await tillsEnabled())) {
    // Kassalar o'chirilgan: har bir xodim o'z shaxsiy kassasida (o'z nomidan) sotadi.
    tillId = null;
    const supabase = await createClient();
    let bq = supabase.from('branches').select('id, name').eq('is_active', true).order('created_at');
    if (user.branchId) bq = bq.eq('id', user.branchId);
    const { data: brs } = await bq;
    const list: { id: string; name: string; branch: string | null }[] = [];
    for (const b of (brs ?? []) as { id: string; name: string }[]) {
      const id = await ensurePersonalTill(user, b.id);
      if (id) list.push({ id, name: b.name, branch: null });
    }
    if (!list.length) return <NoTillCard />;
    const saved = (await cookies()).get(POS_TILL_COOKIE)?.value;
    const picked = list.find((t) => t.id === saved) ?? (list.length === 1 ? list[0] : null);
    if (!picked) return <TillPicker tills={list} />;
    tillId = picked.id;
  } else if (!tillId) {
    if (user.role !== 'admin' && user.role !== 'menejer') return <NoTillCard />;
    const supabase = await createClient();
    let q = supabase
      .from('tills')
      .select('id, name, branch_id, branches!inner(name, is_active)')
      .eq('is_active', true)
      .is('owner_profile_id', null)
      .eq('branches.is_active', true)
      .order('name');
    if (user.branchId) q = q.eq('branch_id', user.branchId);
    const { data: tills } = await q;
    const list = ((tills ?? []) as any[]).map((t) => ({ id: t.id, name: t.name, branch: t.branches?.name ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const saved = (await cookies()).get(POS_TILL_COOKIE)?.value;
    const picked = list.find((t) => t.id === saved) ?? (list.length === 1 ? list[0] : null);
    if (!picked) return <TillPicker tills={list} />;
    tillId = picked.id;
  }
  if (!tillId) return <NoTillCard />;
  const activeTillId: string = tillId;

  // ⚡ Hamma ma'lumot BIR VAQTDA so'raladi (avval qoldiq, rasmlar va QR ketma-ket so'ralardi)
  const [openShift, products, paymentMethods, companySettings, categories, brands, frequentProductIds, stock, coverImages, storePageUrl] =
    await Promise.all([
      getOpenShiftForTillAction(activeTillId),
      listProductsAction(),
      listEnabledPaymentMethodsAction(),
      getCompanySettingsAction().catch(() => null),
      listCategoriesAction().catch(() => []),
      listBrandsAction().catch(() => []),
      getFrequentlySoldProductIdsAction().catch(() => []),
      tillStock(activeTillId).catch(() => undefined),
      getAllCoverImagesAction().catch(() => ({}) as Record<string, { url: string; altText: string | null }>),
      // Chekdagi QR: alohida matn kiritilmagan bo'lsa — do'kon sahifasi (Linktree'ga o'xshash).
      getStorePageUrlAction().catch(() => null),
    ]);

  // Ota mahsuloti arxivlangan yoki o'chirilgan variantlar ham kassada chiqmaydi
  const aliveParents = new Set(products.filter((p: any) => p.is_variant_parent && p.is_active).map((p: any) => p.id));
  const activeProducts = products.filter(
    (p: any) => p.is_active && !p.is_variant_parent && (!p.parent_id || aliveParents.has(p.parent_id))
  );

  return (
    <PosClient
      tillId={activeTillId}
      initialShift={openShift}
      products={activeProducts.map((p: any) => ({
        ...p,
        coverImageUrl: coverImages[p.id]?.url ?? (p.parent_id ? coverImages[p.parent_id]?.url : null) ?? null,
      }))}
      paymentMethods={paymentMethods}
      cashierName={user.fullName}
      brands={brands}
      categories={categories}
      frequentProductIds={frequentProductIds}
      stock={stock}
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

/** Kassa omboridagi mavjud qoldiq (sotuv RPC bilan bir xil ombor: kassa filialining ombori). */
async function tillStock(tillId: string): Promise<Record<string, number> | undefined> {
  const supabase = await createClient();
  // Kassa → filial → ombor bitta so'rovda (avval ikki marta ketma-ket borardi)
  const { data: till } = await supabase.from('tills').select('branch_id, branches(warehouses(id))').eq('id', tillId).maybeSingle();
  const t = till as { branch_id?: string; branches?: { warehouses?: { id: string }[] | null } | null } | null;
  if (!t?.branch_id) return undefined;
  let whId: string | undefined = t.branches?.warehouses?.[0]?.id;
  if (!whId) {
    const { data: wh } = await supabase.from('warehouses').select('id').eq('branch_id', t.branch_id).limit(1).maybeSingle();
    whId = (wh as { id?: string } | null)?.id;
  }
  if (!whId) return undefined;
  const out: Record<string, number> = {};
  const PAGE = 1000;
  for (let from = 0; from < 100_000; from += PAGE) {
    const { data, error } = await supabase
      .from('warehouse_stock')
      .select('product_id, available_quantity')
      .eq('warehouse_id', whId)
      .order('product_id')
      .range(from, from + PAGE - 1);
    if (error) return undefined;
    for (const r of (data ?? []) as { product_id: string; available_quantity: number | string }[]) out[r.product_id] = Number(r.available_quantity ?? 0);
    if (!data || data.length < PAGE) break;
  }
  return out;
}

