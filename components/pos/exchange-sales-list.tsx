'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronDown, History, Loader2, Search, User } from 'lucide-react';
import { listSalesForExchangeAction } from '@/lib/actions/exchange';
import { formatNumber } from '@/lib/utils/format';

type Row = Awaited<ReturnType<typeof listSalesForExchangeAction>>[number];

/** Kassa → «Qaytarib olishlar / Almashtirishlar»: sotuvni tanlash (kunlar bo'yicha). */
export function ExchangeSalesList({ historyHref }: { historyHref?: string } = {}) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const h = setTimeout(async () => {
      try {
        const r = await listSalesForExchangeAction(q);
        if (alive) setRows(r);
      } catch {
        if (alive) setRows([]);
      } finally {
        if (alive) setLoading(false);
      }
    }, q ? 350 : 0);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [q]);

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows ?? []) {
      const d = new Date(r.createdAt).toLocaleDateString('ru-RU');
      if (!m.has(d)) m.set(d, []);
      m.get(d)!.push(r);
    }
    return Array.from(m.entries());
  }, [rows]);

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-28">
      <style>{'@media (max-width: 767px) { [data-topbar] { display: none; } }'}</style>
      <div data-own-header className="rounded-b-[24px] bg-surface px-4 pb-4" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.75rem)' }}>
        <div className="relative flex h-12 items-center justify-center">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push(historyHref ? '/dashboard' : '/pos'))}
            className="absolute left-0 flex h-11 w-11 items-center justify-center text-rose"
            aria-label="back"
          >
            <ChevronLeft size={30} />
          </button>
          <h1 className="px-12 text-center text-[18px] font-bold text-ink">Qaytarib olishlar / Almashtirishlar</h1>
          {historyHref && (
            <Link href={historyHref} className="absolute right-0 flex h-11 w-11 items-center justify-center text-rose" aria-label="Qaytarilganlar tarixi" title="Qaytarilganlar tarixi">
              <History size={24} />
            </Link>
          )}
        </div>
        <div className="relative mt-3">
          <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Sotuv raqami, mijoz, kassir"
            className="h-14 w-full rounded-2xl bg-ink/[0.06] pl-12 pr-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/80 focus:ring-2 focus:ring-rose/30"
          />
        </div>
      </div>

      {loading && !rows && (
        <div className="flex justify-center py-16 text-warm-gray">
          <Loader2 className="animate-spin" />
        </div>
      )}
      {rows && rows.length === 0 && !loading && <p className="px-6 py-14 text-center text-[15px] text-warm-gray">Sotuv topilmadi</p>}

      {groups.map(([day, list]) => (
        <section key={day} className="overflow-hidden rounded-[24px] bg-surface">
          <button
            type="button"
            onClick={() => setClosed((c) => ({ ...c, [day]: !c[day] }))}
            className="flex w-full items-center justify-between border-b border-ink/[0.06] px-5 py-4"
          >
            <span className="text-[22px] font-bold text-ink">{day}</span>
            <ChevronDown size={24} className={`text-warm-gray transition-transform ${closed[day] ? '' : 'rotate-180'}`} />
          </button>
          {!closed[day] && (
            <ul className="divide-y divide-ink/[0.06]">
              {list.map((r) => (
                <li key={r.id}>
                  <Link href={`/pos/exchange/${r.id}`} className="block px-5 py-4 active:bg-ink/[0.03]">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-data text-[16px] font-semibold text-rose">Sotuv #{r.orderNumber}</span>
                      <span className="shrink-0 font-data text-[16px] font-semibold text-rose">{formatNumber(r.total)} UZS</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-3 text-[14px]">
                      <span className="flex items-center gap-2 text-ink/80">
                        <span className="font-data">{new Date(r.createdAt).toLocaleTimeString('ru-RU')}</span>
                        <span className="rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-[13px]">{formatNumber(r.items)} birlik</span>
                      </span>
                      {r.store && <span className="truncate text-warm-gray">{r.store}</span>}
                    </div>
                    {r.person && (
                      <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-ink/[0.06] px-3 py-1 text-[13px] text-ink/80">
                        <User size={14} className="text-rose" />
                        {r.person}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
