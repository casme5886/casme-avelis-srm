import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { storeBySlug, storeCatalog, storeFacets } from '@/lib/store-page/public';
import { StoreProducts } from '@/components/store/store-products';
import { StoreFilters } from '@/components/store/store-filters';
import { StoreHeader } from '@/components/store/store-header';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await storeBySlug(slug);
  return { title: d?.name ?? 'Merko', description: d?.bio ?? undefined };
}

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');
const PER_PAGE = 40;

export default async function StorePublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; n?: string; k?: string; c?: string; b?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const d = await storeBySlug(slug);
  if (!d) notFound();
  // O'chirilgan sahifa: oddiy havola ishlamaydi, faqat chekdagi QR (maxfiy kalit bilan).
  const { storeQrKey } = await import('@/lib/store-page/qr-key');
  const key = !d.pageEnabled ? storeQrKey(slug) : null;
  if (key && sp.k !== key) notFound();

  const { tenantId: _tid, pageEnabled: _pe, ...publicStore } = d;
  const q = (sp.q ?? '').slice(0, 60);
  const shown = Math.min(Math.max(Number(sp.n) || PER_PAGE, PER_PAGE), 400);
  const cat = (sp.c ?? '').slice(0, 120) || null;
  const brand = (sp.b ?? '').slice(0, 120) || null;
  const [catalog, facets, shopCfg] = d.online
    ? await Promise.all([
        storeCatalog(d.tenantId, q, 0, shown, { category: cat, brand }),
        storeFacets(d.tenantId).catch(() => null),
        import('@/lib/shop-orders/server').then((m) => m.shopConfig(d.tenantId)).catch(() => null),
      ])
    : [null, null, null];
  const qs = (extra: Record<string, string | null>) => {
    const o: Record<string, string> = {};
    if (q) o.q = q;
    if (cat) o.c = cat;
    if (brand) o.b = brand;
    if (key) o.k = key;
    for (const [k2, v] of Object.entries(extra)) {
      if (v == null) delete o[k2];
      else o[k2] = v;
    }
    const str = new URLSearchParams(o).toString();
    return `/s/${slug}${str ? `?${str}` : ''}`;
  };

  return (
    <main className="min-h-screen bg-porcelain px-4 pb-28 pt-5 text-ink">
      <div className="mx-auto max-w-2xl">
        <StoreHeader store={publicStore} qrKey={key} />

        {/* Onlayn do'kon: mavjud mahsulotlar */}
        {catalog && (
          <section className="mt-6">
            <h2 className="mb-3 text-[22px] font-bold">Mahsulotlar</h2>
            <div className="mb-4">
              <StoreFilters slug={slug} q={q} value={{ category: cat, brand }} facets={facets} qrKey={key} />
            </div>
            {catalog.products.length === 0 ? (
              <p className="rounded-2xl bg-white p-6 text-center text-slate-400 shadow-sm">Mahsulot topilmadi</p>
            ) : (
              <StoreProducts slug={slug} products={catalog.products} canOrder={!!shopCfg} />
            )}
            {catalog.hasMore && (
              <Link
                href={qs({ n: String(shown + PER_PAGE) })}
                scroll={false}
                className="mt-4 flex h-12 w-full items-center justify-center rounded-2xl bg-white text-[16px] font-semibold text-[#4745DB] shadow-sm"
              >
                Yana ko&apos;rsatish
              </Link>
            )}
          </section>
        )}

        <div className="mt-10 text-center">
          <a href="https://merko.uz" className="text-[12px] text-slate-400">
            Merko
          </a>
        </div>
      </div>
    </main>
  );
}
