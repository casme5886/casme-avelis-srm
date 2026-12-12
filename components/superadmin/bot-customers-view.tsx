'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { EyeOff, ImageOff, Search, Store } from 'lucide-react';
import {
  searchCatalogProductsAction,
  setCatalogBannedAction,
  setProductModerationAction,
  type getBotStatsAction,
  type listCatalogStoresAction,
} from '@/lib/actions/superadmin';
import { useToast } from '@/lib/hooks/use-toast';
import { formatNumber } from '@/lib/utils/format';
import { storeCategory } from '@/lib/store-page/categories';

type Stats = Awaited<ReturnType<typeof getBotStatsAction>>;
type Stores = Awaited<ReturnType<typeof listCatalogStoresAction>>;
type Prod = Awaited<ReturnType<typeof searchCatalogProductsAction>>[number];

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[22px] bg-surface p-4">
      <p className="text-[13px] text-warm-gray">{label}</p>
      <p className="mt-1 text-[26px] font-bold tabular-nums text-ink">{value}</p>
      {sub && <p className="text-[12px] text-warm-gray">{sub}</p>}
    </div>
  );
}

export function BotCustomersView({ stats, stores }: { stats: Stats; stores: Stores }) {
  const max = Math.max(1, ...stats.days.map((d) => d.n));
  const W = 600;
  const H = 120;
  const bw = W / stats.days.length;
  const totalLang = stats.lang.uz + stats.lang.ru || 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Bot mijozlari</h1>
        <p className="text-[15px] text-warm-gray">Merko botida ro&apos;yxatdan o&apos;tgan xaridorlar, bonuslar va onlayn katalog nazorati</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Ro'yxatdan o'tgan" value={formatNumber(stats.registered)} sub={`+${stats.newWeek} shu hafta`} />
        <Kpi label="Chala qolgan" value={formatNumber(stats.inProgress)} sub="ro'yxatni tugatmagan" />
        <Kpi label="Do'konlarga bog'langan" value={formatNumber(stats.linkedChats)} sub="kamida bitta do'kon mijozi" />
        <Kpi
          label="Til"
          value={`${Math.round((stats.lang.uz / totalLang) * 100)}% uz`}
          sub={`${stats.lang.ru} rus · ${stats.gender.female} ayol / ${stats.gender.male} erkak`}
        />
      </div>

      <section className="overflow-hidden rounded-[24px] bg-surface">
        <p className="px-5 pt-4 text-[13px] text-warm-gray">Yangi ro&apos;yxatdan o&apos;tganlar, oxirgi 30 kun</p>
        <svg viewBox={`0 0 ${W} ${H + 18}`} className="mt-2 w-full px-3 pb-2" role="img" aria-label="Kunlik ro'yxatdan o'tish">
          <line x1="0" x2={W} y1={H} y2={H} stroke="currentColor" className="text-ink/10" />
          {stats.days.map((d, i) => {
            const h = d.n > 0 ? Math.max(3, (d.n / max) * (H - 8)) : 0;
            const x = i * bw + 2;
            return (
              <g key={d.date}>
                <rect x={i * bw} y={0} width={bw} height={H} fill="transparent">
                  <title>{`${d.date.split('-').reverse().join('.')}: ${d.n} ta`}</title>
                </rect>
                {h > 0 && <rect x={x} y={H - h} width={Math.max(2, bw - 4)} height={h} rx={3} fill="#4745DB" pointerEvents="none" />}
                {i % 7 === 0 && (
                  <text x={x + (bw - 4) / 2} y={H + 14} textAnchor="middle" className="fill-warm-gray text-[10px]">
                    {d.date.slice(8, 10)}.{d.date.slice(5, 7)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="overflow-hidden rounded-[24px] bg-surface">
          <p className="border-b border-ink/[0.06] px-5 py-3.5 text-[17px] font-bold text-ink">Eng ko&apos;p bot mijozi bor do&apos;konlar</p>
          {stats.top.length === 0 && <p className="px-5 py-5 text-[14px] text-warm-gray">Hali yo&apos;q</p>}
          {stats.top.map((t, i) => (
            <div key={t.id} className="flex items-center gap-3 border-t border-ink/[0.06] px-5 py-2.5 first:border-t-0">
              <span className="w-5 text-[13px] tabular-nums text-warm-gray">{i + 1}</span>
              <span className="flex-1 truncate text-[15px] text-ink">{t.name}</span>
              <span className="font-semibold tabular-nums text-ink">{formatNumber(t.customers)}</span>
            </div>
          ))}
        </section>
        <section className="overflow-hidden rounded-[24px] bg-surface">
          <p className="border-b border-ink/[0.06] px-5 py-3.5 text-[17px] font-bold text-ink">Bonuslar (barcha do&apos;konlar)</p>
          {[
            ['Berilgan, 30 kun', stats.bonus.earned30, 'text-sage'],
            ['Ishlatilgan, 30 kun', stats.bonus.spent30, 'text-rose'],
            ['Mijozlar hisobida hozir', stats.bonus.balance, 'text-ink'],
          ].map(([k, v, cls]) => (
            <div key={k as string} className="flex items-center justify-between border-t border-ink/[0.06] px-5 py-3 first:border-t-0">
              <span className="text-[15px] text-ink/80">{k}</span>
              <span className={`text-[18px] font-bold tabular-nums ${cls}`}>{formatNumber(v as number)} so&apos;m</span>
            </div>
          ))}
        </section>
      </div>

      <CatalogModeration stores={stores} />
    </div>
  );
}

function CatalogModeration({ stores }: { stores: Stores }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Prod[] | null>(null);

  useEffect(() => {
    const t = setTimeout(() => searchCatalogProductsAction(q).then(setItems), 350);
    return () => clearTimeout(t);
  }, [q]);

  function ban(id: string, v: boolean) {
    start(async () => {
      const r = await setCatalogBannedAction(id, v);
      if (r.error) showToast(r.error, 'error');
      router.refresh();
    });
  }
  function hide(p: Prod) {
    start(async () => {
      const r = await setProductModerationAction(p.id, !p.hidden);
      if (r.error) return showToast(r.error, 'error');
      setItems((xs) => (xs ?? []).map((x) => (x.id === p.id ? { ...x, hidden: !p.hidden } : x)));
    });
  }

  const online = stores.filter((s) => s.ownerOn);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="overflow-hidden rounded-[24px] bg-surface">
        <div className="border-b border-ink/[0.06] px-5 py-3.5">
          <p className="text-[17px] font-bold text-ink">Onlayn do&apos;konlar</p>
          <p className="text-[13px] text-warm-gray">Qoidabuzar do&apos;konni Merko katalogidan olib tashlash</p>
        </div>
        {online.length === 0 && <p className="px-5 py-5 text-[14px] text-warm-gray">Onlayn do&apos;kon yo&apos;q</p>}
        {online.map((s) => (
          <div key={s.id} className="flex items-center gap-3 border-t border-ink/[0.06] px-5 py-2.5 first:border-t-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-rose/[0.08] text-rose">
              {s.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.logo} alt="" className="h-full w-full bg-white object-cover" />
              ) : (
                <Store size={16} />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[15px] font-semibold ${s.banned ? 'text-ink/40 line-through' : 'text-ink'}`}>{s.name}</span>
              <span className="block text-[12px] text-warm-gray">
                {storeCategory(s.category) ? `${storeCategory(s.category)!.emoji} ${storeCategory(s.category)!.uz}` : 'Turi belgilanmagan'}
              </span>
            </span>
            <a href={`/s/${s.slug}`} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-rose">
              Ko&apos;rish
            </a>
            <button
              type="button"
              disabled={pending}
              onClick={() => ban(s.id, !s.banned)}
              className={`h-9 rounded-full px-3 text-[13px] font-semibold ${s.banned ? 'bg-sage/[0.12] text-sage' : 'bg-danger/[0.1] text-danger'}`}
            >
              {s.banned ? 'Qaytarish' : 'Olib tashlash'}
            </button>
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-[24px] bg-surface">
        <div className="border-b border-ink/[0.06] px-5 py-3.5">
          <p className="text-[17px] font-bold text-ink">Mahsulotlar nazorati</p>
          <p className="text-[13px] text-warm-gray">Nomaqbul mahsulot yoki rasmni katalogdan yashirish. Bo&apos;sh qidiruv — yashirilganlar.</p>
        </div>
        <div className="p-3">
          <label className="flex h-11 items-center gap-2 rounded-full bg-ink/[0.05] px-4">
            <Search size={17} className="text-warm-gray" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mahsulot nomi yoki SKU" className="h-full flex-1 bg-transparent text-[15px] outline-none" />
          </label>
        </div>
        {items === null && <p className="px-5 pb-4 text-[14px] text-warm-gray">Yuklanmoqda…</p>}
        {items?.length === 0 && <p className="px-5 pb-4 text-[14px] text-warm-gray">{q ? 'Topilmadi' : "Yashirilgan mahsulot yo'q"}</p>}
        {items?.map((p) => (
          <div key={p.id} className="flex items-center gap-3 border-t border-ink/[0.06] px-5 py-2.5">
            {p.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.image} alt="" className={`h-11 w-11 shrink-0 rounded-lg object-cover ${p.hidden ? 'opacity-40 grayscale' : ''}`} />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-ink/[0.05] text-warm-gray">
                <ImageOff size={16} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-ink">{p.name}</span>
              <span className="block truncate text-[12px] text-warm-gray">
                {p.store} · {formatNumber(p.price)}
              </span>
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={() => hide(p)}
              className={`flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-semibold ${p.hidden ? 'bg-sage/[0.12] text-sage' : 'bg-danger/[0.1] text-danger'}`}
            >
              {p.hidden ? 'Qaytarish' : (
                <>
                  <EyeOff size={14} /> Yashirish
                </>
              )}
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
