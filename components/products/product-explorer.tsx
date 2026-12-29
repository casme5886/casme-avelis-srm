'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useMemo, useState, useTransition, useEffect, useRef } from 'react';
import { CATALOG_STATS_DATA_EVT, type CatalogStats } from '@/components/products/catalog-stats';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Search, Filter, ChevronDown, Archive, RotateCcw, X, ImageOff, Plus, ArchiveRestore, Printer, MoreHorizontal, Download, ScanBarcode, Box, Layers, Pencil, Copy, Trash2 } from 'lucide-react';
import { usePerms } from '@/lib/auth/perms-context';
import { CATALOG_MORE_EVT } from '@/components/products/catalog-stats';
import { QuickReceiveSheet } from '@/components/products/quick-receive-sheet';
import { archiveProductAction, restoreProductAction, listArchivedProductsAction, setProductsOriginalAction } from '@/lib/actions/products';
import { exportToCSV, exportToExcel } from '@/lib/utils/export';
import { Dropdown } from '@/components/ui/dropdown';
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
import { ProductPhotoViewer } from '@/components/products/product-photo-viewer';
import { listProductImagesAction } from '@/lib/actions/product-images';
import { BarcodeScannerModal } from '@/components/products/barcode-scanner-modal';
import { formatNumber } from '@/lib/utils/format';
import {
  ProductFilterSheet,
  EMPTY_PRODUCT_FILTERS,
  countProductFilters,
  type ProductFilters,
} from '@/components/products/product-filter-sheet';
import { matchesTokens, searchTokens } from '@/lib/search';

type Product = {
  id: string;
  sku: string;
  name_i18n: { uz?: string };
  sale_price: number;
  cost_price?: number;
  wholesale_price?: number;
  primary_supplier_id?: string | null;
  is_weighted?: boolean;
  is_original?: boolean;
  is_active: boolean;
  barcode: string | null;
  categories: { name: string } | null;
  brands: { name: string } | null;
};

type CoverImage = { url: string; altText: string | null };

type SortKey = 'newest' | 'name' | 'sku' | 'price_asc' | 'price_desc';

const PAGE_SIZE = 40;
const STATE_KEY = 'merko:catalog:state';
const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function ProductExplorer({
  products,
  categories,
  brands,
  coverImages,
  canManage,
  stockByProduct,
  variantCounts = {},
  lowStockProductIds,
  warehouses = [],
  suppliers = [],
  productsByWarehouse = {},
  archivedCount = 0,
  originalEnabled = false,
  statsByTop,
  canSeeCost = false,
}: {
  products: Product[];
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  coverImages: Record<string, CoverImage>;
  canManage: boolean;
  stockByProduct: Record<string, number>;
  variantCounts?: Record<string, number>;
  lowStockProductIds: string[];
  warehouses?: { id: string; name: string }[];
  suppliers?: { id: string; name: string }[];
  /** ombor ID -> shu omborda qoldig'i bor mahsulot ID'lari */
  productsByWarehouse?: Record<string, string[]>;
  archivedCount?: number;
  /** «Original» filtri — faqat yoqilgan do'konda (Avelis) */
  originalEnabled?: boolean;
  /** asosiy mahsulot ID -> [nomlar, dona, tannarx summasi, sotish summasi] — statistika filtrga qarab */
  statsByTop?: Record<string, [number, number, number, number]>;
  canSeeCost?: boolean;
}) {
  const lowStockSet = useMemo(() => new Set(lowStockProductIds), [lowStockProductIds]);
  const { showToast } = useToast();
  const router = useRouter();
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];
  const [isPending, startTransition] = useTransition();

  const [searchTerm, setSearchTerm] = useState('');
  const [pf, setPf] = useState<ProductFilters>(EMPTY_PRODUCT_FILTERS);
  const statusFilter = pf.status;
  const setStatusFilter = (s: ProductFilters['status']) => setPf((p) => ({ ...p, status: s }));
  const sortKey: SortKey = pf.sort;
  const [showFilters, setShowFilters] = useState(false);
  const [typePicker, setTypePicker] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    const on = () => setMoreOpen(true);
    window.addEventListener(CATALOG_MORE_EVT, on);
    return () => window.removeEventListener(CATALOG_MORE_EVT, on);
  }, []);
  const perms = usePerms();
  const canSeeArchive = perms.canSeeCost;
  const canReceive = perms.role === 'admin' || perms.role === 'omborchi';
  const [actionProduct, setActionProduct] = useState<Product | null>(null);
  const [receiveProduct, setReceiveProduct] = useState<Product | null>(null);

  /** "Nusxa yaratish": mahsulot ma'lumotlarini yangi mahsulot qoralamasiga yozib, yaratish oynasini ochadi */
  function duplicateProduct(p: Product) {
    const x = p as any;
    try {
      localStorage.setItem(
        'merko:product:new-draft',
        JSON.stringify({
          nameUz: `${p.name_i18n?.uz ?? ''} (nusxa)`,
          unit: x.unit ?? 'dona',
          costPrice: x.cost_price != null ? String(Number(x.cost_price)) : '',
          salePrice: p.sale_price != null ? String(Number(p.sale_price)) : '',
          wholesalePrice: x.wholesale_price ? String(Number(x.wholesale_price)) : '',
          brandId: x.brand_id ?? '',
          categoryId: x.category_id ?? '',
          supplierId: x.primary_supplier_id ?? '',
          description: x.description_i18n?.uz ?? '',
          isWeighted: !!x.is_weighted,
          freePrice: x.free_price !== false,
          isMarked: !!x.has_serial_tracking,
        })
      );
    } catch {
      /* ignore */
    }
    router.push('/products/new');
  }

  async function archiveOne(p: Product) {
    if (!(await confirmDialog(t('archive_confirm_named').replace('{name}', p.name_i18n?.uz ?? p.sku)))) return;
    try {
      await archiveProductAction(p.id);
      showToast(t('saved'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    }
  }
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [labelPrintProduct, setLabelPrintProduct] = useState<Product | null>(null);
  // Katalogda rasmga bosilganda — to'liq ekranli ko'rish (Billz uslubi).
  const [photoView, setPhotoView] = useState<{ product: Product; images: string[] } | null>(null);
  function openPhotos(p: Product, coverUrl: string) {
    setPhotoView({ product: p, images: [coverUrl] });
    listProductImagesAction(p.id)
      .then((imgs) => {
        const urls = imgs.map((im) => im.urls.large || im.urls.original).filter(Boolean) as string[];
        if (urls.length) setPhotoView((cur) => (cur && cur.product.id === p.id ? { ...cur, images: urls } : cur));
      })
      .catch(() => {});
  }

  // ✅ YANGI: mobil "Tezkor qidiruv" tugmasi — kamerani ochib, shtrix
  // kod/QR kodni skanerlaydi. Aniq mos mahsulot topilsa, uning
  // Quick View'ini bevosita ochadi; topilmasa — skanerlangan kodni
  // qidiruv maydoniga qo'yib, natijalarni ko'rsatadi.
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  function handleCodeDetected(code: string) {
    setIsScannerOpen(false);
    const trimmed = code.trim();
    const match = products.find((p) => p.barcode?.trim() === trimmed || p.sku.trim() === trimmed);

    if (match) {
      if (window.matchMedia('(max-width: 767px)').matches) router.push(`/products/${match.id}`);
      else setQuickViewProduct(match);
      showToast(match.name_i18n?.uz ?? trimmed, 'success');
      return;
    }

    setSearchTerm(trimmed);
    setPage(1);
    showToast(t('no_product_for_code'), 'error');
    searchInputRef.current?.focus();
  }

  // ✅ YANGI: mobil "Barchasi / Faol / Nofaol" filter-chip'lari uchun
  // hisoblar — status filtridan qat'i nazar, TO'LIQ ro'yxatdan.
  const statusCounts = useMemo(
    () => ({
      all: products.length,
      active: products.filter((p) => p.is_active).length,
      inactive: products.filter((p) => !p.is_active).length,
      out: products.filter((p) => !(p as any).is_variant_parent && (stockByProduct[p.id] ?? 0) <= 0).length,
      original: products.filter((p) => p.is_original).length,
    }),
    [products, stockByProduct]
  );

  // ✅ YANGI: arxivlangan mahsulotlarni ko'rish — avval bu funksiya
  // umuman yo'q edi, shuning uchun arxivlangan mahsulotni QAYTARIB
  // BO'LMAS edi.
  const [showArchived, setShowArchived] = useState(false);
  const [archivedProducts, setArchivedProducts] = useState<Product[]>([]);
  const [isLoadingArchived, setIsLoadingArchived] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const exportRows = () =>
    filtered.map((p) => ({
      SKU: p.sku,
      Nomi: p.name_i18n?.uz,
      Kategoriya: p.categories?.name,
      Brend: p.brands?.name,
      Qoldiq: stockByProduct[p.id] ?? 0,
      Narx: p.sale_price,
      Holati: p.is_active ? 'Faol' : 'Nofaol',
    }));

  async function handleExcelExport() {
    setIsExportingExcel(true);
    try {
      await exportToExcel('mahsulotlar', exportRows());
    } finally {
      setIsExportingExcel(false);
    }
  }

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
      // Qisqartirib yozish: "med jel c" → Medicube Collagen Jelly Cream.
      // Variant shtrix-kodi/SKU bo'yicha ham asosiy mahsulot topiladi.
      const tk = searchTokens(searchTerm);
      result = result.filter((p) =>
        matchesTokens(tk, p.name_i18n?.uz, (p.name_i18n as any)?.ru, p.sku, p.barcode, p.brands?.name, (p as any).variantSearch as string | undefined)
      );
    }
    if (pf.category) result = result.filter((p) => p.categories?.name === pf.category);
    if (pf.brand) result = result.filter((p) => p.brands?.name === pf.brand);
    if (pf.supplierId) result = result.filter((p) => p.primary_supplier_id === pf.supplierId);
    if (pf.sku.trim()) {
      const s = pf.sku.trim().toLowerCase();
      result = result.filter((p) => p.sku.toLowerCase().includes(s));
    }
    if (pf.warehouseId) {
      const inWh = new Set(productsByWarehouse[pf.warehouseId] ?? []);
      result = result.filter((p) => inWh.has(p.id));
    }
    const inRange = (v: number | undefined, a?: number, b?: number) =>
      (a === undefined || Number(v ?? 0) >= a) && (b === undefined || Number(v ?? 0) <= b);
    result = result.filter(
      (p) =>
        inRange(p.cost_price, pf.costMin, pf.costMax) &&
        inRange(p.sale_price, pf.saleMin, pf.saleMax) &&
        inRange(p.wholesale_price, pf.wholesaleMin, pf.wholesaleMax)
    );
    if (pf.status === 'original') result = result.filter((p) => p.is_original);
    else if (pf.status === 'out') result = result.filter((p) => !(p as any).is_variant_parent && (stockByProduct[p.id] ?? 0) <= 0);
    else if (pf.status !== 'all') result = result.filter((p) => (pf.status === 'active' ? p.is_active : !p.is_active));
    if (pf.weighted !== 'all') result = result.filter((p) => !!p.is_weighted === (pf.weighted === 'yes'));

    const sorted = [...result].sort((a, b) => {
      switch (sortKey) {
        case 'sku':
          return a.sku.localeCompare(b.sku);
        case 'price_asc':
          return Number(a.sale_price) - Number(b.sale_price);
        case 'price_desc':
          return Number(b.sale_price) - Number(a.sale_price);
        case 'name':
          return (a.name_i18n?.uz ?? '').localeCompare(b.name_i18n?.uz ?? '');
        default:
          // Yangi qo'shilgan mahsulotlar tepada
          return String((b as any).created_at ?? '').localeCompare(String((a as any).created_at ?? ''));
      }
    });

    return sorted;
  }, [products, searchTerm, pf, productsByWarehouse, sortKey, stockByProduct]);

  // Billz'dagidek: sahifalar yo'q — pastga tushgan sari mahsulotlar ketma-ket qo'shilib boradi
  // 📊 Tepadagi statistika — tanlangan filtr/qidiruvga mos (Original, Tugagan, brend va h.k.)
  useEffect(() => {
    if (!statsByTop) return;
    let detail: CatalogStats | null = null;
    if (!showArchived) {
      // Tovar nomlari — filtrdagi barcha mahsulotlar soni (tab'dagi son bilan bir xil)
      const st = { names: filtered.length, units: 0, cost: canSeeCost ? 0 : null, sale: 0 } as CatalogStats;
      for (const p of filtered) {
        const v = statsByTop[p.id];
        if (!v) continue;
        st.units += v[1];
        if (st.cost != null) st.cost += v[2];
        st.sale += v[3];
      }
      detail = st;
    }
    window.dispatchEvent(new CustomEvent(CATALOG_STATS_DATA_EVT, { detail }));
  }, [filtered, showArchived, statsByTop, canSeeCost]);

  const pageItems = filtered.slice(0, page * PAGE_SIZE);
  const hasMore = pageItems.length < filtered.length;
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setPage((p) => p + 1), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, pageItems.length]);

  // Mahsulotga kirib qaytganda — katalog o'sha joyidan (qidiruv, filtr, aylantirish joyi) davom etadi
  const restoredRef = useRef(false);
  const pendingScroll = useRef<number | null>(null);
  const [restoreTick, setRestoreTick] = useState(0);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STATE_KEY);
      if (raw) {
        const st = JSON.parse(raw);
        if (typeof st.searchTerm === 'string') setSearchTerm(st.searchTerm);
        if (st.pf) setPf({ ...EMPTY_PRODUCT_FILTERS, ...st.pf });
        if (st.page > 1) setPage(st.page);
        if (typeof st.y === 'number' && st.y > 0) pendingScroll.current = st.y;
      }
    } catch {
      /* ignore */
    }
    restoredRef.current = true;
    setRestoreTick(1);
  }, []);
  // Qaytishda joyni tiklash: Next o'zi sahifani tepaga surib yuborishi, rasmlar va
  // mahsulotlar kech chizilishi mumkin — shuning uchun ~2,5 soniya davomida joyni ushlab turamiz.
  // Foydalanuvchi o'zi aylantirsa (barmoq / g'ildirak) — darhol to'xtatamiz.
  const restoringRef = useRef(false);
  useEffect(() => {
    if (pendingScroll.current == null) return;
    const y = pendingScroll.current;
    pendingScroll.current = null;
    restoringRef.current = true;
    const started = performance.now();
    let raf = 0;
    let stable = 0;
    const stop = () => {
      restoringRef.current = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('keydown', stop);
    };
    const tick = () => {
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      if (Math.abs(window.scrollY - y) > 4 && maxY >= y - 4) window.scrollTo(0, y);
      stable = Math.abs(window.scrollY - y) <= 4 ? stable + 1 : 0;
      if (performance.now() - started > 2500 || stable > 45) return stop();
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('keydown', stop);
    raf = requestAnimationFrame(tick);
    return stop;
  }, [restoreTick]);
  const stateRef = useRef({ searchTerm, pf, page });
  stateRef.current = { searchTerm, pf, page };
  useEffect(() => {
    let tm: number | undefined;
    const save = () => {
      if (!restoredRef.current || restoringRef.current) return;
      try {
        sessionStorage.setItem(STATE_KEY, JSON.stringify({ ...stateRef.current, y: window.scrollY }));
      } catch {
        /* ignore */
      }
    };
    const onScroll = () => {
      window.clearTimeout(tm);
      tm = window.setTimeout(save, 120);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      window.clearTimeout(tm);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', save);
    };
  }, []);
  useEffect(() => {
    if (!restoredRef.current) return;
    try {
      const raw = sessionStorage.getItem(STATE_KEY);
      const y = raw ? JSON.parse(raw).y ?? 0 : 0;
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ searchTerm, pf, page, y }));
    } catch {
      /* ignore */
    }
  }, [searchTerm, pf, page]);

  const activeFilterCount = countProductFilters(pf);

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

  function selectAllFiltered() {
    setSelectedIds(new Set(filtered.map((p) => p.id)));
  }

  async function handleBulkOriginal(value: boolean) {
    const n = selectedIds.size;
    if (!await confirmDialog(value ? `${n} ta mahsulotga «Original» belgisi qo'yilsinmi?` : `${n} ta mahsulotdan «Original» belgisi olib tashlansinmi?`)) return;
    startTransition(async () => {
      try {
        const r = await setProductsOriginalAction(Array.from(selectedIds), value);
        showToast(value ? `✓ ${r.updated} ta mahsulot — Original` : `${r.updated} ta mahsulotdan Original olib tashlandi`, 'success');
        setSelectedIds(new Set());
        router.refresh();
      } catch (e) {
        showToast((e as Error).message, 'error');
      }
    });
  }

  async function handleBulkArchive() {
    if (!await confirmDialog(`${selectedIds.size} ${t('selected_count')}`)) return;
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
    <div className="space-y-0 md:space-y-4">
      {/* ✅ YANGI: mobil filter-chip qatori (Barchasi / Faol / Nofaol) —
          Billz uslubidagi katalog sahifasiga o'xshab, gorizontal scroll
          qiluvchi "pill" tugmalar. Xuddi shu `statusFilter` holatini
          boshqaradi — pastdagi to'liq filter panelidagi <select> bilan
          bir xil manba (DRY). */}
      <div className="-mx-4 flex gap-2 overflow-x-auto rounded-t-[24px] bg-surface px-4 pb-2 pt-3 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
        {(['all', 'active', 'out'] as const).map((key) => (
          <button
            key={key}
            onClick={() => {
              setShowArchived(false);
              setStatusFilter(key);
              setPage(1);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${
              !showArchived && statusFilter === key
                ? 'border-rose bg-rose-soft text-rose'
                : 'border-ink/10 bg-surface text-ink/70'
            }`}
          >
            {key === 'out' ? t('status_out') : t(key)}
            <span className="font-data text-xs opacity-70">({formatNumber(statusCounts[key])})</span>
          </button>
        ))}
        {canSeeArchive && (
          <button
            onClick={() => setShowArchived(true)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${
              showArchived ? 'border-rose bg-rose-soft text-rose' : 'border-ink/10 bg-surface text-ink/70'
            }`}
          >
            {t('archive_tab')}
            <span className="font-data text-xs opacity-70">({formatNumber(showArchived ? archivedProducts.length : archivedCount)})</span>
          </button>
        )}
        {originalEnabled && (
          <button
            onClick={() => {
              setShowArchived(false);
              setStatusFilter('original');
              setPage(1);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${
              !showArchived && statusFilter === 'original' ? 'border-rose bg-rose-soft text-rose' : 'border-ink/10 bg-surface text-ink/70'
            }`}
          >
            Original
            <span className="font-data text-xs opacity-70">({formatNumber(statusCounts.original)})</span>
          </button>
        )}
      </div>

      <div className="max-md:-mx-4 max-md:border-b max-md:border-ink/[0.06] max-md:bg-surface max-md:px-4 max-md:pb-3 max-md:pt-1 flex items-center gap-2 sm:gap-3">
        {/* ✅ YANGI: qidiruv + "Filtrlar" + "+" (mahsulot qo'shish) bitta
            qatorda — mobil ekranda ham yonma-yon, alohida qatorlarga
            bo'linib ketmaydi. */}
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input
              ref={searchInputRef}
              type="search"
              data-no-clear
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder={t('search')}
              className="w-full rounded-2xl border border-ink/10 bg-surface py-2.5 pl-11 pr-4 text-[15px] outline-none transition-colors focus:border-rose focus:ring-4 focus:ring-rose-soft/50 max-md:h-12 max-md:border-transparent max-md:bg-ink/[0.05] max-md:pr-16 md:pr-11"
            />
            {/* Yozilganda: filtr o'rnida «×» — qidiruvni tozalaydi (telefon); kompyuterda — maydon ichida «×» */}
            {searchTerm && (
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearchTerm('');
                  setPage(1);
                }}
                aria-label="Qidiruvni tozalash"
                className="absolute inset-y-0 right-0 flex w-14 items-center justify-center text-warm-gray max-md:border-l max-md:border-ink/10 md:w-11"
              >
                <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-ink/[0.18] text-white">
                  <X size={13} strokeWidth={3.2} />
                </span>
              </button>
            )}
            {/* Telefon: filtr qidiruv maydonining ichida, o'ng tomonda (Billz'dagidek) */}
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-label={t('filters')}
              className={searchTerm ? 'hidden' : 'absolute inset-y-0 right-0 flex w-14 items-center justify-center border-l border-ink/10 text-rose sm:hidden'}
            >
              <Filter size={20} className="fill-current" />
              {activeFilterCount > 0 && (
                <span className="absolute right-2 top-1.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose px-1 text-[10px] font-semibold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {canManage && (
            <span className="shrink-0">
              {/* Mobil: faqat "+" belgisi. Desktop (sm+): "+ Yangi mahsulot" matni bilan. Bosilganda tur tanlanadi (Billz'dagidek). */}
              <Button type="button" onClick={() => setTypePicker(true)} aria-label={t('new_product')} className="w-10 px-0 max-sm:h-12 max-sm:w-12 max-sm:rounded-2xl sm:w-auto sm:px-4">
                <Plus size={18} />
                <span className="hidden sm:inline">{t('new_product')}</span>
              </Button>
            </span>
          )}

          {/* Mobil: kvadrat, faqat ikonka (och-rose fon). Desktop (sm+):
              avvalgidek matn + chevron bilan to'liq tugma. */}
          <button
            onClick={() => setShowFilters((v) => !v)}
            aria-label={t('filters')}
            className="relative hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-soft text-rose transition-colors hover:bg-rose-soft/70 sm:flex sm:h-auto sm:w-auto sm:gap-2 sm:rounded-lg sm:border sm:border-ink/10 sm:bg-surface sm:px-4 sm:py-2.5 sm:text-sm sm:font-medium sm:text-ink sm:hover:bg-ink/5"
          >
            <Filter size={16} className="fill-current" />
            <span className="hidden sm:inline">{t('filters')}</span>
            {activeFilterCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose px-1 text-[10px] font-semibold text-white sm:static sm:h-5 sm:min-w-[1.25rem] sm:text-xs sm:font-normal">
                {activeFilterCount}
              </span>
            )}
                      </button>
        </div>

        {/* Desktop (sm+): eksport tugmalari + "Arxivlanganlar" alohida
            ko'rinadi. Mobilda esa joy tejash uchun bitta "..." menyu
            ostiga yashiriladi (pastga qarang). */}
        <div className="hidden sm:flex sm:items-center sm:gap-2">
          {perms.isOwner && <ExportButtons filename="mahsulotlar" data={exportRows()} />}

          {canManage && canSeeArchive && (
            <button
              onClick={() => setShowArchived((v) => !v)}
              className="flex items-center justify-center gap-2 rounded-lg border border-ink/10 bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-ink/5"
            >
              <ArchiveRestore size={15} />
              {showArchived ? t('back_to_active') : t('view_archived')}
            </button>
          )}
        </div>

        {/* ✅ YANGI: mobil — CSV / Excel / Chop etish / Arxivlanganlar
            bitta "..." (ko'proq) tugmasi ostida, joy tejash uchun. */}
      </div>

      {showArchived && canSeeArchive ? (
        <Card className="overflow-hidden max-md:-mx-4 max-md:rounded-none max-md:rounded-b-[24px] max-md:shadow-none">
          {isLoadingArchived ? (
            <p className="p-6 text-center text-sm text-warm-gray">{t('loading')}</p>
          ) : archivedProducts.length === 0 ? (
            <EmptyState title={t('no_archived_products')} description="" />
          ) : (
            <>
            <ul className="divide-y divide-ink/5 md:hidden">
              {archivedProducts.map((p: any) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold text-ink">{p.name_i18n?.uz ?? '—'}</p>
                    <p className="mt-0.5 font-data text-sm text-rose">{formatNumber(Number(p.sale_price))} {t('som')}</p>
                    <p className="truncate font-data text-xs text-warm-gray">{[p.sku, p.barcode].filter(Boolean).join(' / ')}</p>
                  </div>
                  {perms.isOwner && (
                    <button
                      type="button"
                      onClick={() => handleRestore(p.id)}
                      className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-rose/[0.08] px-3 text-[14px] font-semibold text-rose"
                    >
                      <RotateCcw size={15} />
                      {t('restore_button')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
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
            </div>
            </>
          )}
        </Card>
      ) : (
        <>
      {showFilters && (
        <ProductFilterSheet
          value={pf}
          options={{
            warehouses: warehouses.map((w) => ({ id: w.id, label: w.name })),
            categories: categories.map((c) => ({ id: c.name, label: c.name })),
            suppliers: suppliers.map((x) => ({ id: x.id, label: x.name })),
            brands: brands.map((b) => ({ id: b.name, label: b.name })),
          }}
          onClose={() => setShowFilters(false)}
          onApply={(f) => {
            setPf(f);
            setPage(1);
            setShowFilters(false);
          }}
        />
      )}

      {canManage && selectedIds.size > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-rose/20 bg-rose-soft px-4 py-2.5 animate-slide-up">
          <span className="text-sm font-medium text-rose">
            {selectedIds.size} {t('selected_count')}
          </span>
          <div className="flex flex-wrap justify-end gap-2">
            {selectedIds.size < filtered.length && (
              <Button size="sm" variant="secondary" onClick={selectAllFiltered}>
                Hammasini tanlash ({filtered.length})
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => setSelectedIds(new Set())}>
              {t('cancel')}
            </Button>
            {originalEnabled && perms.canSeeCost && (
              <>
                <Button size="sm" onClick={() => handleBulkOriginal(true)} disabled={isPending}>
                  ✓ Original
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleBulkOriginal(false)} disabled={isPending}>
                  Original emas
                </Button>
              </>
            )}
            {perms.isOwner && (
              <Button size="sm" variant="danger" onClick={handleBulkArchive} disabled={isPending}>
                <Archive size={14} className="mr-1.5" />
                {t('archive')}
              </Button>
            )}
          </div>
        </div>
      )}

      <Card className="overflow-hidden max-md:-mx-4 max-md:rounded-none max-md:rounded-b-[24px] max-md:shadow-none">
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
                    setPf(EMPTY_PRODUCT_FILTERS);
                  }}
                >
                  {t('clear_filters')}
                </Button>
              )
            }
          />
        ) : (
          <>
          <div className="hidden md:block">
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
                        {variantCounts[p.id] ? (
                          <span className="ml-2 inline-flex rounded-full bg-rose/[0.1] px-2 py-0.5 text-[11px] font-semibold text-rose">
                            {variantCounts[p.id]} variant
                          </span>
                        ) : null}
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
                          {perms.isOwner && (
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
          </div>

          {/* ✅ YANGI: mobil karta-ro'yxat (Billz katalog uslubida) —
              jadval o'rniga rasm + nom + narx + qty/SKU/shtrix-kod
              qatori bilan, ekran kichik bo'lganda. */}
          <ul className="divide-y divide-ink/5 md:hidden">
            {pageItems.map((p) => {
              const cover = coverImages[p.id];
              const stock = stockByProduct[p.id] ?? 0;
              const metaParts = [`${formatNumber(stock)} ${t('unit_pieces')}`, p.sku];
              if (p.barcode) metaParts.push(p.barcode);

              return (
                <li key={p.id}>
                  <div
                    role="link"
                    tabIndex={0}
                    onClick={() => router.push(`/products/${p.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && router.push(`/products/${p.id}`)}
                    className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors active:bg-rose-soft/30"
                  >
                    {cover ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openPhotos(p, cover.url);
                        }}
                        className="shrink-0"
                        aria-label={p.name_i18n?.uz ?? ''}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cover.url}
                          alt={cover.altText ?? ''}
                          loading="lazy"
                          className="h-14 w-14 rounded-xl border border-ink/10 object-cover"
                        />
                      </button>
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-ink/5 text-warm-gray">
                        <ImageOff size={18} />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-ink">{p.name_i18n?.uz ?? '—'}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="font-data text-sm font-semibold text-rose">
                          {formatNumber(Number(p.sale_price))}
                        </span>
                        <span className="text-xs text-warm-gray">{t('som')}</span>
                        {variantCounts[p.id] ? (
                          <span className="ml-1 inline-flex items-center rounded-full bg-rose/[0.1] px-1.5 py-0.5 text-[10px] font-semibold text-rose">
                            {variantCounts[p.id]} variant
                          </span>
                        ) : null}
                        {!p.is_active && (
                          <span className="ml-1">
                            <ProductStatusBadge isActive={p.is_active} />
                          </span>
                        )}
                        {lowStockSet.has(p.id) && (
                          <span className="inline-flex items-center rounded-full bg-amber-soft px-1.5 py-0.5 text-[10px] font-medium text-amber">
                            {t('low_stock_badge')}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate font-data text-xs text-warm-gray">{metaParts.join(' / ')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActionProduct(p);
                      }}
                      aria-label={t('actions')}
                      className="-mr-2 flex h-12 w-11 shrink-0 items-center justify-center self-center text-warm-gray active:text-rose"
                    >
                      <MoreHorizontal size={24} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          </>
        )}

        {filtered.length > 0 && (
          <div ref={sentinelRef} className="border-t border-ink/10 px-4 py-4 text-center text-sm text-warm-gray">
            {hasMore ? t('loading') : `${formatNumber(filtered.length)} ${t('unit_pieces')}`}
          </div>
        )}
      </Card>
        </>
      )}

      {/* ✅ YANGI: Billz uslubidagi suzuvchi "Tezkor qidiruv" tugmasi —
          bosilganda sahifa tepasiga chiqib, qidiruv maydoniga fokus
          qo'yadi. Faqat mobil ekranda va faol ro'yxatda ko'rinadi. */}
      {!showArchived && <div aria-hidden className="h-20 md:hidden" />}
      {!showArchived && (
        <button
          onClick={() => setIsScannerOpen(true)}
          className="fixed inset-x-0 z-30 mx-auto flex h-[60px] w-fit items-center gap-3 rounded-full bg-rose px-9 text-[19px] font-semibold text-white shadow-[0_10px_30px_rgba(71,69,219,0.35)] transition-transform active:scale-95 md:hidden"
          style={{ bottom: 'calc(5.75rem + max(env(safe-area-inset-bottom), 30px))' }}
        >
          <ScanBarcode size={26} strokeWidth={2.2} />
          {t('quick_search')}
        </button>
      )}

      <BarcodeScannerModal
        open={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        title={t('quick_search')}
        onDetected={handleCodeDetected}
      />

      {photoView && (
        <ProductPhotoViewer
          key={`${photoView.product.id}-${photoView.images.length}`}
          images={photoView.images}
          title={photoView.product.name_i18n?.uz ?? ''}
          price={`${formatNumber(Number(photoView.product.sale_price))} UZS`}
          meta={[photoView.product.sku, photoView.product.barcode].filter(Boolean).join(' / ')}
          onClose={() => setPhotoView(null)}
        />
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
      {actionProduct && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setActionProduct(null)} aria-hidden="true" />
          <div className="relative w-full max-w-md space-y-3 rounded-t-[28px] bg-surface px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-6 shadow-2xl animate-slide-up sm:rounded-[28px] sm:pb-4">
            <div className="pb-2 text-center">
              <p className="text-[22px] font-bold text-ink">{t('choose_action')}</p>
              <p className="mt-1 line-clamp-1 text-[14px] text-warm-gray">{actionProduct.name_i18n?.uz}</p>
            </div>
            {[
              canReceive && !(actionProduct as any).is_variant_parent
                ? { key: 'recv', icon: <Plus size={24} className="text-rose" />, label: t('add_stock'), run: () => setReceiveProduct(actionProduct) }
                : null,
              canManage ? { key: 'edit', icon: <Pencil size={22} className="text-rose" />, label: t('edit'), run: () => router.push(`/products/${actionProduct.id}/edit`) } : null,
              { key: 'label', icon: <Printer size={22} className="text-rose" />, label: t('print_price_labels'), run: () => setLabelPrintProduct(actionProduct) },
              canManage ? { key: 'dup', icon: <Copy size={22} className="text-rose" />, label: t('make_copy'), run: () => duplicateProduct(actionProduct) } : null,
              perms.isOwner ? { key: 'arch', icon: <Trash2 size={22} className="text-danger" />, label: t('archive'), run: () => archiveOne(actionProduct) } : null,
            ]
              .filter(Boolean)
              .map((o) => (
                <button
                  key={o!.key}
                  type="button"
                  onClick={() => {
                    const run = o!.run;
                    setActionProduct(null);
                    run();
                  }}
                  className="flex w-full items-center gap-4 rounded-2xl bg-ink/[0.045] px-5 py-4 text-left text-[17px] font-medium text-ink active:bg-ink/[0.08]"
                >
                  <span className="flex w-6 justify-center">{o!.icon}</span>
                  {o!.label}
                </button>
              ))}
            <button type="button" onClick={() => setActionProduct(null)} className="mt-3 h-14 w-full rounded-2xl bg-ink/[0.045] text-[17px] font-medium text-ink/70">
              {t('close')}
            </button>
          </div>
        </div>
      )}

      {receiveProduct && (
        <QuickReceiveSheet
          open
          onClose={() => {
            setReceiveProduct(null);
            router.refresh();
          }}
          productId={receiveProduct.id}
          productName={receiveProduct.name_i18n?.uz ?? ''}
          currentStock={stockByProduct[receiveProduct.id] ?? 0}
          currentCost={Number((receiveProduct as any).cost_price ?? 0)}
          showCost={perms.canSeeCost}
          warehouses={warehouses}
        />
      )}

      {moreOpen && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setMoreOpen(false)} aria-hidden="true" />
          <div className="relative w-full max-w-md space-y-3 rounded-t-[28px] bg-surface px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-6 shadow-2xl animate-slide-up sm:rounded-[28px] sm:pb-4">
            <p className="pb-2 text-center text-[22px] font-bold text-ink">{t('choose_action')}</p>
            {[
              ...(perms.isOwner
                ? [
                    { key: 'xlsx', icon: <Download size={22} className="text-rose" />, label: isExportingExcel ? t('downloading') : 'Excel', run: handleExcelExport },
                    { key: 'csv', icon: <Download size={22} className="text-rose" />, label: 'CSV', run: () => exportToCSV('mahsulotlar', exportRows()) },
                  ]
                : []),
              { key: 'print', icon: <Printer size={22} className="text-rose" />, label: t('print_button'), run: () => window.print() },
            ].map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void o.run();
                }}
                className="flex w-full items-center gap-4 rounded-2xl bg-ink/[0.045] px-5 py-4 text-left text-[17px] font-medium text-ink active:bg-ink/[0.08]"
              >
                <span className="flex w-6 justify-center">{o.icon}</span>
                {o.label}
              </button>
            ))}
            <button type="button" onClick={() => setMoreOpen(false)} className="mt-3 h-14 w-full rounded-2xl bg-ink/[0.045] text-[17px] font-medium text-ink/70">
              {t('close')}
            </button>
          </div>
        </div>
      )}

      {typePicker && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setTypePicker(false)} aria-hidden="true" />
          <div className="relative w-full max-w-md space-y-3 rounded-t-[28px] bg-surface px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-6 shadow-2xl animate-slide-up sm:rounded-[28px] sm:pb-4">
            <div className="pb-2 text-center">
              <p className="text-[22px] font-bold text-ink">{t('new_product_title')}</p>
              <p className="mt-1 text-[15px] text-warm-gray">{t('np_type_sub')}</p>
            </div>
            {[
              { href: '/products/new', icon: <Box size={26} />, title: t('np_type_product'), desc: t('np_type_product_desc') },
              { href: '/products/new?type=variant', icon: <Layers size={26} />, title: t('np_type_variant'), desc: t('np_type_variant_desc') },
            ].map((o) => (
              <Link
                key={o.href}
                href={o.href}
                onClick={() => setTypePicker(false)}
                className="flex items-center gap-4 rounded-2xl bg-ink/[0.045] px-5 py-4 active:bg-ink/[0.08]"
              >
                <span className="text-rose">{o.icon}</span>
                <span className="min-w-0">
                  <span className="block text-[18px] font-semibold text-ink">{o.title}</span>
                  <span className="block text-[14px] text-warm-gray">{o.desc}</span>
                </span>
              </Link>
            ))}
            <button type="button" onClick={() => setTypePicker(false)} className="mt-3 h-14 w-full rounded-2xl bg-ink/[0.045] text-[17px] font-medium text-ink/70">
              {t('close')}
            </button>
          </div>
        </div>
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
