'use client';

import { useMemo, useState, useTransition, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  Archive,
  RotateCcw,
  X,
  ImageOff,
  Plus,
  ArchiveRestore,
  Printer,
} from 'lucide-react';
import { archiveProductAction, restoreProductAction, listArchivedProductsAction } from '@/lib/actions/products';
import { ProductLabelPrint } from '@/components/products/product-label-print';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TableScroll } from '@/components/ui/table-scroll';
import { EmptyState } from '@/components/ui/empty-state';
import { ExportButtons } from '@/components/reports/export-buttons';
import { ProductStatusBadge } from '@/components/products/product-status-badge';
import { ProductQuickViewDrawer } from '@/components/products/product-quick-view-drawer';
import { formatNumber } from '@/lib/utils/format';

type Product = {
  id: string;
  sku: string;
  name_i18n: { uz?: string };
  sale_price: number;
  is_active: boolean;
  barcode: string | null;
  categories: { name: string } | null;
  brands: { name: string } | null;
};

type CoverImage = { url: string; altText: string | null };

type SortKey = 'name' | 'sku' | 'price_asc' | 'price_desc';

const PAGE_SIZE = 15;
const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function ProductExplorer({
  products,
  categories,
  brands,
  coverImages,
  canManage,
  stockByProduct,
  lowStockProductIds,
}: {
  products: Product[];
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  coverImages: Record<string, CoverImage>;
  canManage: boolean;
  stockByProduct: Record<string, number>;
  lowStockProductIds: string[];
}) {
  const lowStockSet = useMemo(() => new Set(lowStockProductIds), [lowStockProductIds]);
  const { showToast } = useToast();
  const router = useRouter();
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];
  const [isPending, startTransition] = useTransition();

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [labelPrintProduct, setLabelPrintProduct] = useState<Product | null>(null);

  // ✅ YANGI: arxivlangan mahsulotlarni ko'rish — avval bu funksiya
  // umuman yo'q edi, shuning uchun arxivlangan mahsulotni QAYTARIB
  // BO'LMAS edi.
  const [showArchived, setShowArchived] = useState(false);
  const [archivedProducts, setArchivedProducts] = useState<Product[]>([]);
  const [isLoadingArchived, setIsLoadingArchived] = useState(false);

  useEffect(() => {
    if (!showArchived) return;
    setIsLoadingArchived(true);
    listArchivedProductsAction()
      .then((data) => setArchivedProducts(data as any))
      .catch(() => setArchivedProducts([]))
      .finally(() => setIsLoadingArchived(false));
  }, [showArchived]);

  async function handleRestore(productId: string) {
    try {
      await restoreProductAction(productId);
      setArchivedProducts((prev) => prev.filter((p) => p.id !== productId));
      showToast(t('restore_success'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    }
  }

  const filtered = useMemo(() => {
    let result = products;

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.name_i18n?.uz?.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode?.toLowerCase().includes(q)
      );
    }
    if (categoryFilter) {
      result = result.filter((p) => p.categories?.name === categoryFilter);
    }
    if (brandFilter) {
      result = result.filter((p) => p.brands?.name === brandFilter);
    }
    if (statusFilter !== 'all') {
      result = result.filter((p) => (statusFilter === 'active' ? p.is_active : !p.is_active));
    }

    const sorted = [...result].sort((a, b) => {
      switch (sortKey) {
        case 'sku':
          return a.sku.localeCompare(b.sku);
        case 'price_asc':
          return Number(a.sale_price) - Number(b.sale_price);
        case 'price_desc':
          return Number(b.sale_price) - Number(a.sale_price);
        default:
          return (a.name_i18n?.uz ?? '').localeCompare(b.name_i18n?.uz ?? '');
      }
    });

    return sorted;
  }, [products, searchTerm, categoryFilter, brandFilter, statusFilter, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const activeFilterCount = [categoryFilter, brandFilter, statusFilter !== 'all' ? 1 : ''].filter(Boolean).length;

  function resetFilters() {
    setCategoryFilter('');
    setBrandFilter('');
    setStatusFilter('all');
    setSortKey('name');
    setPage(1);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAllOnPage() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = pageItems.every((p) => next.has(p.id));
      pageItems.forEach((p) => (allSelected ? next.delete(p.id) : next.add(p.id)));
      return next;
    });
  }

  function handleBulkArchive() {
    if (!confirm(`${selectedIds.size} ${t('selected_count')}`)) return;
    startTransition(async () => {
      let ok = 0;
      for (const id of selectedIds) {
        try {
          await archiveProductAction(id);
          ok++;
        } catch {
          /* keyingi elementga o'tamiz */
        }
      }
      showToast(`${ok}/${selectedIds.size}`, ok === selectedIds.size ? 'success' : 'error');
      setSelectedIds(new Set());
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            placeholder={t('search')}
            className="w-full rounded-lg border border-ink/10 bg-surface py-2.5 pl-9 pr-3 text-sm outline-none transition-colors focus:border-rose"
          />
        </div>

        <button
          onClick={() => setShowFilters((v) => !v)}
          className="flex items-center justify-center gap-2 rounded-lg border border-ink/10 bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-ink/5"
        >
          <SlidersHorizontal size={15} />
          {t('filters')}
          {activeFilterCount > 0 && (
            <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose px-1 text-xs text-white">
              {activeFilterCount}
            </span>
          )}
          <ChevronDown size={14} className={`transition-transform ${showFilters ? 'rotate-180' : ''}`} />
        </button>

        {canManage && (
          <Link href="/products/new">
            <Button className="w-full sm:w-auto">
              <Plus size={16} className="mr-1.5" />
              {t('new_product')}
            </Button>
          </Link>
        )}

        <ExportButtons
          filename="mahsulotlar"
          data={filtered.map((p) => ({
            SKU: p.sku,
            Nomi: p.name_i18n?.uz,
            Kategoriya: p.categories?.name,
            Brend: p.brands?.name,
            Qoldiq: stockByProduct[p.id] ?? 0,
            Narx: p.sale_price,
            Holati: p.is_active ? 'Faol' : 'Nofaol',
          }))}
        />

        {canManage && (
          <button
            onClick={() => setShowArchived((v) => !v)}
            className="flex items-center justify-center gap-2 rounded-lg border border-ink/10 bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-ink/5"
          >
            <ArchiveRestore size={15} />
            {showArchived ? t('back_to_active') : t('view_archived')}
          </button>
        )}
      </div>

      {showArchived ? (
        <Card className="overflow-hidden">
          {isLoadingArchived ? (
            <p className="p-6 text-center text-sm text-warm-gray">{t('loading')}</p>
          ) : archivedProducts.length === 0 ? (
            <EmptyState title={t('no_archived_products')} description="" />
          ) : (
            <TableScroll>
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
                  <tr>
                    <th className="px-4 py-3 font-medium">SKU</th>
                    <th className="px-4 py-3 font-medium">{t('name')}</th>
                    <th className="px-4 py-3 font-medium">{t('category')}</th>
                    <th className="px-4 py-3 text-right font-medium">{t('price')}</th>
                    <th className="w-32 px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {archivedProducts.map((p: any) => (
                    <tr key={p.id} className="border-b border-ink/5 last:border-0">
                      <td className="px-4 py-2.5 font-data text-warm-gray">{p.sku}</td>
                      <td className="px-4 py-2.5">{p.name_i18n?.uz}</td>
                      <td className="px-4 py-2.5 text-warm-gray">{p.categories?.name ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right font-data">{formatNumber(Number(p.sale_price))}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Button size="sm" variant="secondary" onClick={() => handleRestore(p.id)}>
                          <RotateCcw size={13} className="mr-1" />
                          {t('restore_button')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Card>
      ) : (
        <>
      {showFilters && (
        <Card className="animate-slide-up p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-warm-gray">{t('category')}</label>
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-ink/10 bg-surface px-3 py-2 text-sm outline-none focus:border-rose"
              >
                <option value="">{t('all')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-warm-gray">{t('brand')}</label>
              <select
                value={brandFilter}
                onChange={(e) => {
                  setBrandFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-ink/10 bg-surface px-3 py-2 text-sm outline-none focus:border-rose"
              >
                <option value="">{t('all')}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-warm-gray">{t('status')}</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as typeof statusFilter);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-ink/10 bg-surface px-3 py-2 text-sm outline-none focus:border-rose"
              >
                <option value="all">{t('all')}</option>
                <option value="active">{t('active')}</option>
                <option value="inactive">{t('inactive')}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-warm-gray">{t('sort')}</label>
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="w-full rounded-lg border border-ink/10 bg-surface px-3 py-2 text-sm outline-none focus:border-rose"
              >
                <option value="name">{t('sort_name')}</option>
                <option value="sku">SKU</option>
                <option value="price_asc">{t('sort_price_asc')}</option>
                <option value="price_desc">{t('sort_price_desc')}</option>
              </select>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <button
              onClick={resetFilters}
              className="mt-3 flex items-center gap-1 text-xs font-medium text-rose hover:underline"
            >
              <X size={13} /> {t('clear_filters')}
            </button>
          )}
        </Card>
      )}

      {canManage && selectedIds.size > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-rose/20 bg-rose-soft px-4 py-2.5 animate-slide-up">
          <span className="text-sm font-medium text-rose">
            {selectedIds.size} {t('selected_count')}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setSelectedIds(new Set())}>
              {t('cancel')}
            </Button>
            <Button size="sm" variant="danger" onClick={handleBulkArchive} disabled={isPending}>
              <Archive size={14} className="mr-1.5" />
              {t('archive')}
            </Button>
          </div>
        </div>
      )}

      <Card className="overflow-hidden">
        {pageItems.length === 0 ? (
          <EmptyState
            title={t('product_not_found')}
            description={searchTerm || activeFilterCount > 0 ? t('try_different_search') : t('no_products_added')}
            action={
              (searchTerm || activeFilterCount > 0) && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSearchTerm('');
                    resetFilters();
                  }}
                >
                  {t('clear_filters')}
                </Button>
              )
            }
          />
        ) : (
          <TableScroll>
            <table className="w-full min-w-[820px] text-sm">
              <thead className="sticky top-0 z-10 border-b border-ink/10 bg-porcelain text-left text-xs uppercase tracking-wide text-warm-gray">
                <tr>
                  {canManage && (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={t('select_all')}
                        checked={pageItems.length > 0 && pageItems.every((p) => selectedIds.has(p.id))}
                        onChange={toggleSelectAllOnPage}
                        className="h-4 w-4 rounded border-ink/20 accent-rose"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3 font-medium">{t('image')}</th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">{t('name')}</th>
                  <th className="px-4 py-3 font-medium">{t('category')}</th>
                  <th className="px-4 py-3 font-medium">{t('brand')}</th>
                  <th className="px-4 py-3 text-right font-medium">{t('stock_col')}</th>
                  <th className="px-4 py-3 text-right font-medium">{t('price')}</th>
                  <th className="px-4 py-3 font-medium">{t('status')}</th>
                  <th className="w-10 px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {pageItems.map((p) => {
                  const cover = coverImages[p.id];
                  return (
                    <tr
                      key={p.id}
                      className="group cursor-pointer border-b border-ink/5 transition-colors last:border-0 hover:bg-rose-soft/30"
                      onClick={() => setQuickViewProduct(p)}
                    >
                      {canManage && (
                        <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={p.name_i18n?.uz}
                            checked={selectedIds.has(p.id)}
                            onChange={() => toggleSelect(p.id)}
                            className="h-4 w-4 rounded border-ink/20 accent-rose"
                          />
                        </td>
                      )}
                      <td className="px-4 py-2.5">
                        {cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cover.url}
                            alt={cover.altText ?? ''}
                            loading="lazy"
                            className="h-10 w-10 rounded-lg border border-ink/10 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink/5 text-warm-gray">
                            <ImageOff size={16} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-data text-xs text-warm-gray">{p.sku}</td>
                      <td className="px-4 py-2.5 font-medium text-ink group-hover:text-rose">
                        {p.name_i18n?.uz ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-warm-gray">{p.categories?.name ?? '—'}</td>
                      <td className="px-4 py-2.5 text-warm-gray">{p.brands?.name ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right font-data">
                        <span className={(stockByProduct[p.id] ?? 0) <= 0 ? 'text-danger' : 'text-ink'}>
                          {formatNumber(stockByProduct[p.id] ?? 0)}
                        </span>
                        {lowStockSet.has(p.id) && (
                          <span className="ml-1.5 inline-flex items-center rounded-full bg-amber-soft px-1.5 py-0.5 text-[10px] font-medium text-amber">
                            {t('low_stock_badge')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-data">
                        {formatNumber(Number(p.sale_price))}
                      </td>
                      <td className="px-4 py-2.5">
                        <ProductStatusBadge isActive={p.is_active} />
                      </td>
                      <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setLabelPrintProduct(p)}
                            title={t('print_label_button')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-warm-gray opacity-0 transition-all hover:bg-ink/5 hover:text-ink group-hover:opacity-100"
                          >
                            <Printer size={15} />
                          </button>
                          {canManage && (
                            <RowActions
                              productId={p.id}
                              isActive={p.is_active}
                              onDone={() => showToast(t('status_updated'), 'success')}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}

        {filtered.length > 0 && (
          <div className="flex items-center justify-between border-t border-ink/10 px-4 py-3 text-sm">
            <p className="text-warm-gray">
              <span className="font-data">{filtered.length}</span> {t('of')}{' '}
              <span className="font-data">{(page - 1) * PAGE_SIZE + 1}</span>–
              <span className="font-data">{Math.min(page * PAGE_SIZE, filtered.length)}</span>
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t('previous')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('next')}
              </Button>
            </div>
          </div>
        )}
      </Card>
        </>
      )}

      <ProductQuickViewDrawer
        product={quickViewProduct}
        stockQuantity={quickViewProduct ? (stockByProduct[quickViewProduct.id] ?? 0) : undefined}
        onClose={() => setQuickViewProduct(null)}
      />

      {labelPrintProduct && (
        <ProductLabelPrint
          sku={labelPrintProduct.sku}
          name={labelPrintProduct.name_i18n?.uz ?? ''}
          price={Number(labelPrintProduct.sale_price)}
          barcode={labelPrintProduct.barcode}
          onClose={() => setLabelPrintProduct(null)}
        />
      )}
    </div>
  );
}

function RowActions({
  productId,
  isActive,
  onDone,
}: {
  productId: string;
  isActive: boolean;
  onDone: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const { t } = useTranslation();

  function handleToggle() {
    startTransition(async () => {
      try {
        if (isActive) {
          await archiveProductAction(productId);
        } else {
          await restoreProductAction(productId);
        }
        onDone();
      } catch {
        /* xato bo'lsa ham UI qulamasin */
      }
    });
  }

  return (
    <button
      onClick={handleToggle}
      disabled={isPending}
      title={isActive ? t('archive') : t('unarchive')}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-warm-gray opacity-0 transition-all hover:bg-ink/5 hover:text-ink group-hover:opacity-100"
    >
      {isActive ? <Archive size={15} /> : <RotateCcw size={15} />}
    </button>
  );
}
