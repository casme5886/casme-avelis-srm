'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { BarChart3, Boxes, Package, Banknote, Wallet, TrendingUp, MoreHorizontal } from 'lucide-react';

const EVT = 'merko:catalog-stats';

// Faqat xotirada: odatda yopiq; ilova qayta ochilganda yana yopiq bo'ladi (Billz'dagidek)
let statsOpen = false;
function readOpen() {
  return statsOpen;
}

/** Topbar: profil oldidagi statistika tugmasi (faqat Katalog sahifasida). */
export function CatalogStatsButton() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(readOpen());
    const on = () => setOpen(readOpen());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  if (pathname !== '/products') return null;
  const toggle = () => {
    const next = !open;
    statsOpen = next;
    setOpen(next);
    window.dispatchEvent(new Event(EVT));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={open}
      aria-label="Katalog statistikasi"
      title="Katalog statistikasi"
      className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors sm:h-10 sm:w-10 ${
        open ? 'bg-rose text-white' : 'bg-ink/[0.06] text-rose hover:bg-ink/10'
      }`}
    >
      <BarChart3 size={22} />
    </button>
  );
}

export const CATALOG_MORE_EVT = 'merko:catalog-more';

/** Topbar (telefon): katalogning "•••" menyusi — Excel, CSV, chop etish. Statistika tugmasi oldida turadi. */
export function CatalogMoreButton() {
  const pathname = usePathname();
  if (pathname !== '/products') return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CATALOG_MORE_EVT))}
      aria-label="Ko'proq"
      className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.06] text-ink/70 transition-colors hover:bg-ink/10 sm:hidden"
    >
      <MoreHorizontal size={22} />
    </button>
  );
}

export type CatalogStats = {
  names: number;
  units: number;
  cost: number | null;
  sale: number;
};

const fmt = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e9) return { v: (n / 1e9).toFixed(1).replace('.0', '').replace('.', ','), u: 'mlrd' };
  if (a >= 1e6) return { v: Math.round(n / 1e6).toLocaleString('ru-RU'), u: 'mln' };
  if (a >= 1e3) return { v: Math.round(n / 1e3).toLocaleString('ru-RU'), u: 'ming' };
  return { v: Math.round(n).toLocaleString('ru-RU'), u: '' };
};

/** Katalog sahifasi: statistika tugmasi bosilganda ochiladigan gorizontal kartalar. */
export const CATALOG_STATS_DATA_EVT = 'merko:catalog-stats-data';

export function CatalogStatsStrip({ stats: allStats }: { stats: CatalogStats }) {
  const [open, setOpen] = useState(false);
  // Katalogdagi filtr/qidiruv natijasi bo'yicha statistika (null — butun katalog)
  const [filteredStats, setFilteredStats] = useState<CatalogStats | null>(null);
  useEffect(() => {
    const on = (e: Event) => setFilteredStats((e as CustomEvent<CatalogStats | null>).detail ?? null);
    window.addEventListener(CATALOG_STATS_DATA_EVT, on);
    return () => window.removeEventListener(CATALOG_STATS_DATA_EVT, on);
  }, []);
  const stats = filteredStats ?? allStats;
  useEffect(() => {
    setOpen(readOpen());
    const on = () => setOpen(readOpen());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  if (!open) return null;

  const cards: { icon: React.ReactNode; label: string; value: string; unit: string; hint?: string }[] = [
    { icon: <Boxes size={22} />, label: 'Tovar nomlari', value: stats.names.toLocaleString('ru-RU'), unit: 'ta', hint: 'Qoldig‘i bor' },
    { icon: <Package size={22} />, label: 'Tovar birligi', value: stats.units.toLocaleString('ru-RU'), unit: 'ta', hint: 'Jami dona' },
  ];
  if (stats.cost != null) {
    const c = fmt(stats.cost);
    cards.push({ icon: <Banknote size={22} />, label: 'Kirib kelish narxi summasi', value: c.v, unit: `${c.u} UZS`.trim() });
  }
  const s = fmt(stats.sale);
  cards.push({ icon: <Wallet size={22} />, label: 'Sotish narxi summasi', value: s.v, unit: `${s.u} UZS`.trim() });
  if (stats.cost != null) {
    const p = fmt(stats.sale - stats.cost);
    cards.push({ icon: <TrendingUp size={22} />, label: 'Kutilayotgan foyda', value: p.v, unit: `${p.u} UZS`.trim() });
  }

  return (
    <div
      className="-mx-4 -mt-4 rounded-b-[24px] bg-surface pb-3 pt-1 animate-fade-in sm:mx-0 sm:mt-0 sm:rounded-[24px] sm:bg-transparent sm:p-0"
      role="region"
      data-stats-strip
      aria-label="Katalog statistikasi"
    >
      <div className="flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:px-0 [&::-webkit-scrollbar]:hidden">
        {cards.map((c) => (
          <div
            key={c.label}
            className="flex min-w-[190px] shrink-0 snap-start items-center gap-3 rounded-2xl bg-surface px-4 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_2px_10px_-2px_rgb(0_0_0/0.08)] ring-1 ring-ink/[0.04]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose/10 text-rose [&>svg]:h-5 [&>svg]:w-5">{c.icon}</span>
            <span className="min-w-0">
              <span className="block whitespace-nowrap text-[15px] font-semibold leading-tight text-ink">{c.label}</span>
              <span className="block whitespace-nowrap">
                <b className="font-display text-[17px] font-bold text-rose">{c.value}</b>
                <span className="ml-1 text-[14px] text-warm-gray">{c.unit}</span>
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
