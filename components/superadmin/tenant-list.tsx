'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Search } from 'lucide-react';
import { formatNumber } from '@/lib/utils/format';

export type TRow = {
  id: string;
  name: string;
  slug: string;
  host: string;
  plan: string;
  yearly: boolean;
  extras: number;
  priority: boolean;
  stores: number;
  maxStores: number;
  users: number;
  orders30: number;
  revenue30: number;
  lastOrderAt: string | null;
  createdAt: string;
  expiresAt: string | null;
  daysLeft: number | null;
  access: 'ok' | 'limited' | 'blocked' | 'expired';
  trial: boolean;
  price: number;
};

const FILTERS = [
  ['all', 'Hammasi'],
  ['active', 'Faol'],
  ['trial', 'Sinovda'],
  ['soon', '7 kunda tugaydi'],
  ['inactive', 'Savdosiz'],
  ['expired', "Muddati o'tgan"],
  ['blocked', 'Bloklangan'],
] as const;
type F = (typeof FILTERS)[number][0];

const SORTS = [
  ['new', 'Yangilari'],
  ['revenue', 'Savdo (30 kun)'],
  ['expires', 'Muddati yaqin'],
  ['name', 'Nomi'],
] as const;

function ago(iso: string | null) {
  if (!iso) return 'savdo yo‘q';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? 'bugun savdo' : d === 1 ? 'kecha savdo' : `${d} kun oldin savdo`;
}

function match(t: TRow, f: F) {
  switch (f) {
    case 'active':
      return t.access === 'ok' && !t.trial;
    case 'trial':
      return t.trial && t.access === 'ok';
    case 'soon':
      return t.daysLeft !== null && t.daysLeft >= 0 && t.daysLeft <= 7;
    case 'inactive':
      return t.access === 'ok' && (!t.lastOrderAt || Date.now() - new Date(t.lastOrderAt).getTime() > 7 * 86400000);
    case 'expired':
      return t.access === 'expired' || t.access === 'limited';
    case 'blocked':
      return t.access === 'blocked';
    default:
      return true;
  }
}

export function TenantList({ rows }: { rows: TRow[] }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState<F>('all');
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('new');
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([k]) => [k, rows.filter((t) => match(t, k)).length])), [rows]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out = rows.filter((t) => match(t, f) && (!s || `${t.name} ${t.slug} ${t.plan}`.toLowerCase().includes(s)));
    return out.sort((a, b) =>
      sort === 'revenue'
        ? b.revenue30 - a.revenue30
        : sort === 'expires'
          ? (a.daysLeft ?? 9e9) - (b.daysLeft ?? 9e9)
          : sort === 'name'
            ? a.name.localeCompare(b.name)
            : b.createdAt.localeCompare(a.createdAt),
    );
  }, [rows, q, f, sort]);

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="flex h-12 flex-1 items-center gap-2 rounded-2xl bg-surface px-4">
          <Search size={18} className="text-warm-gray" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Biznes nomi, manzili yoki tarif" className="w-full bg-transparent text-[15px] outline-none" enterKeyHint="search" />
        </label>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-12 rounded-2xl bg-surface px-4 text-[15px] text-ink" aria-label="Saralash">
          {SORTS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
        {FILTERS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setF(k)}
            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium ${f === k ? 'bg-rose text-white' : 'bg-surface text-ink/75'}`}
          >
            {l}
            <span className={`rounded-full px-1.5 text-[11.5px] font-bold ${f === k ? 'bg-white/25' : 'bg-ink/[0.06]'}`}>{counts[k]}</span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-[24px] bg-surface">
        {list.length === 0 && <p className="px-5 py-10 text-center text-warm-gray">Hech narsa topilmadi</p>}
        {list.map((t, i) => {
          const badge =
            t.access === 'blocked'
              ? { txt: 'Bloklangan', cls: 'bg-danger/[0.12] text-danger' }
              : t.access === 'expired' || t.access === 'limited'
                ? { txt: "Muddati o'tgan", cls: 'bg-danger/[0.12] text-danger' }
                : t.trial
                  ? { txt: `Sinov${t.daysLeft !== null ? `, ${t.daysLeft} kun` : ''}`, cls: 'bg-rose/[0.12] text-rose' }
                  : t.daysLeft !== null && t.daysLeft <= 7
                    ? { txt: `${t.daysLeft} kun qoldi`, cls: 'bg-amber/[0.15] text-amber' }
                    : { txt: 'Faol', cls: 'bg-sage/[0.12] text-sage' };
          const idle = t.access === 'ok' && (!t.lastOrderAt || Date.now() - new Date(t.lastOrderAt).getTime() > 7 * 86400000);
          return (
            <Link key={t.id} href={`/superadmin/${t.id}`} className={`flex items-center gap-3.5 px-5 py-4 hover:bg-ink/[0.02] active:bg-ink/[0.03] ${i ? 'border-t border-ink/[0.06]' : ''}`}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose text-[17px] font-semibold text-white">{t.name.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="truncate text-[16.5px] font-semibold text-ink">{t.name}</p>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold ${badge.cls}`}>{badge.txt}</span>
                  {t.priority && <span className="shrink-0 rounded-full bg-amber/[0.15] px-2 py-0.5 text-[12px] font-semibold text-amber">Ustuvor</span>}
                </div>
                <p className="truncate text-[13.5px] text-warm-gray">
                  {t.host} · {t.plan}
                  {t.yearly ? ' (yillik)' : ''}
                  {t.extras ? ` + ${t.extras} qo'shimcha` : ''} · {t.stores}/{t.maxStores} do'kon · {t.users} xodim
                </p>
                <p className="truncate text-[13px] text-warm-gray/85">
                  <span className={idle ? 'font-medium text-amber' : ''}>{ago(t.lastOrderAt)}</span> · 30 kun: {t.orders30} ta · {formatNumber(t.revenue30)} so'm
                </p>
              </div>
              <div className="hidden shrink-0 text-right sm:block">
                <p className="text-[15px] font-semibold text-ink">{t.trial ? '—' : `${formatNumber(t.price)}`}</p>
                <p className="text-[12px] text-warm-gray">{t.expiresAt ? t.expiresAt.split('-').reverse().join('.') : 'muddatsiz'}</p>
              </div>
              <ChevronRight size={20} className="shrink-0 text-ink/30" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
