'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRightLeft, CheckCircle2, ChevronLeft, KeyRound, Loader2 } from 'lucide-react';
import { billzConnectAction, billzImportClientsPageAction, billzImportProductsPageAction } from '@/lib/actions/billz-import';

type Conn = {
  token: string;
  shops: { id: string; name: string }[];
  productCount: number;
  clientCount: number;
  warehouses: { id: string; name: string }[];
};

const card = 'rounded-[28px] bg-surface p-5';

export function BillzImportView() {
  const [secret, setSecret] = useState('');
  const [conn, setConn] = useState<Conn | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [priceShop, setPriceShop] = useState('');
  const [shopMap, setShopMap] = useState<Record<string, string>>({});
  const [withProducts, setWithProducts] = useState(true);
  const [withImages, setWithImages] = useState(true);
  const [withClients, setWithClients] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ stage: string; done: number; total: number }>({ stage: '', done: 0, total: 0 });
  const [stats, setStats] = useState({ products: 0, clients: 0, skipped: 0 });
  const [errors, setErrors] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const stopRef = useRef(false);

  async function connect() {
    setError(null);
    setConnecting(true);
    const r = await billzConnectAction(secret);
    setConnecting(false);
    if ('error' in r) {
      setError(r.error);
      return;
    }
    setSecret(''); // kalit endi kerak emas — xotiradan o'chiramiz
    setConn(r);
    setPriceShop(r.shops[0]?.id ?? '');
    // Do'konlarni nomi o'xshash omborga, bo'lmasa birinchi omborga bog'laymiz.
    const map: Record<string, string> = {};
    r.shops.forEach((s, i) => {
      const same = r.warehouses.find((w) => w.name.trim().toLowerCase() === s.name.trim().toLowerCase());
      map[s.id] = same?.id ?? (i === 0 ? r.warehouses[0]?.id ?? '' : '');
    });
    setShopMap(map);
  }

  async function run() {
    if (!conn) return;
    stopRef.current = false;
    setRunning(true);
    setFinished(false);
    setErrors([]);
    setStats({ products: 0, clients: 0, skipped: 0 });
    const cleanMap = Object.fromEntries(Object.entries(shopMap).filter(([, w]) => w));
    const addErr = (e: string[]) => e.length && setErrors((prev) => [...prev, ...e].slice(-50));

    try {
      if (withProducts) {
        const perPage = withImages ? 15 : 50;
        const pages = Math.max(1, Math.ceil(conn.productCount / perPage));
        for (const phase of ['base', 'variants'] as const) {
          for (let page = 1; page <= pages + 1 && !stopRef.current; page++) {
            setProgress({ stage: phase === 'base' ? 'products' : 'variants', done: Math.min(page - 1, pages), total: pages });
            const r = await billzImportProductsPageAction({ token: conn.token, page, phase, priceShopId: priceShop, shopMap: cleanMap, withImages });
            if (r.error) throw new Error(r.error);
            setStats((s) => ({ ...s, products: s.products + r.created, skipped: s.skipped + r.skipped }));
            addErr(r.errors);
            if (r.done) break;
          }
        }
      }
      if (withClients && !stopRef.current) {
        const pages = Math.max(1, Math.ceil(conn.clientCount / 100));
        for (let page = 1; page <= pages + 1 && !stopRef.current; page++) {
          setProgress({ stage: 'clients', done: Math.min(page - 1, pages), total: pages });
          const r = await billzImportClientsPageAction({ token: conn.token, page });
          if (r.error) throw new Error(r.error);
          setStats((s) => ({ ...s, clients: s.clients + r.created, skipped: s.skipped + r.skipped }));
          addErr(r.errors);
          if (r.done) break;
        }
      }
      setFinished(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Xatolik');
    } finally {
      setRunning(false);
    }
  }

  const stageLabel: Record<string, string> = {
    products: 'Mahsulotlar',
    variants: 'Variantlar',
    clients: 'Mijozlar',
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/settings" className="flex h-10 w-10 items-center justify-center rounded-full text-rose hover:bg-rose-soft" aria-label="Orqaga">
          <ChevronLeft size={26} />
        </Link>
        <h1 className="text-[26px] font-bold text-ink">Billz&apos;dan ko&apos;chirish</h1>
      </div>

      <section className={card}>
        <p className="text-[15px] leading-relaxed text-ink/80">
          Billz&apos;dagi mahsulotlar (narxlar, variantlar, qoldiqlar, rasmlar) va mijozlar Merko&apos;ga ko&apos;chiriladi.
          Avval ko&apos;chirilganlar qayta qo&apos;shilmaydi, shuning uchun bir necha marta ishga tushirsa bo&apos;ladi.
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px] text-warm-gray">
          <li>Billz admin panelida: Sozlamalar → Integratsiyalar → yangi API kalit yarating (o&apos;qish huquqi yetarli).</li>
          <li>Kalitni pastga joylang. Kalit saqlanmaydi — faqat shu ko&apos;chirish uchun ishlatiladi.</li>
        </ol>
      </section>

      {!conn && (
        <section className={`${card} space-y-3`}>
          <label className="block text-sm font-medium text-ink">Billz API kaliti</label>
          <div className="flex items-center gap-2 rounded-2xl bg-ink/[0.05] px-4">
            <KeyRound size={18} className="text-warm-gray" />
            <input
              type="password"
              autoComplete="off"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="secret token"
              className="h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
            />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            type="button"
            onClick={connect}
            disabled={connecting || secret.trim().length < 10}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-50"
          >
            {connecting ? <Loader2 size={20} className="animate-spin" /> : <ArrowRightLeft size={20} />} Ulanish va tekshirish
          </button>
        </section>
      )}

      {conn && (
        <>
          <section className={card}>
            <p className="text-[17px] font-semibold text-ink">Billz&apos;da topildi</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                ['Mahsulot', conn.productCount],
                ['Mijoz', conn.clientCount],
                ["Do'kon", conn.shops.length],
              ].map(([l, v]) => (
                <div key={String(l)} className="rounded-2xl bg-ink/[0.04] py-3">
                  <p className="font-data text-[22px] font-bold text-ink">{Number(v).toLocaleString('ru-RU')}</p>
                  <p className="text-[13px] text-warm-gray">{l}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-warm-gray">Mahsulot soniga variantlar ham kiradi.</p>
          </section>

          <section className={`${card} space-y-4`}>
            <div>
              <p className="text-[15px] font-semibold text-ink">Narxlar qaysi do&apos;kondan olinsin</p>
              <p className="text-[13px] text-warm-gray">Merko&apos;da mahsulotning bitta narxi bo&apos;ladi.</p>
              <select value={priceShop} onChange={(e) => setPriceShop(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-ink/10 bg-white px-3">
                {conn.shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className="text-[15px] font-semibold text-ink">Qoldiqlar qaysi omborga tushsin</p>
              <div className="mt-2 space-y-2">
                {conn.shops.map((s) => (
                  <div key={s.id} className="flex items-center gap-2">
                    <span className="w-2/5 truncate text-[14px] text-ink/80">{s.name}</span>
                    <span className="text-warm-gray">→</span>
                    <select
                      value={shopMap[s.id] ?? ''}
                      onChange={(e) => setShopMap((m) => ({ ...m, [s.id]: e.target.value }))}
                      className="h-11 min-w-0 flex-1 rounded-xl border border-ink/10 bg-white px-2 text-[14px]"
                    >
                      <option value="">Ko&apos;chirilmasin</option>
                      {conn.warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2 border-t border-ink/[0.06] pt-4">
              {[
                ['Mahsulotlar (narx, variant, qoldiq)', withProducts, setWithProducts],
                ['Mahsulot rasmlari', withImages, setWithImages],
                ['Mijozlar', withClients, setWithClients],
              ].map(([label, val, set]) => (
                <label key={String(label)} className="flex items-center gap-3 text-[15px] text-ink">
                  <input
                    type="checkbox"
                    checked={val as boolean}
                    disabled={running || (label === 'Mahsulot rasmlari' && !withProducts)}
                    onChange={(e) => (set as (v: boolean) => void)(e.target.checked)}
                    className="h-5 w-5 accent-[#4745DB]"
                  />
                  {String(label)}
                </label>
              ))}
            </div>
          </section>

          {(running || finished || stats.products + stats.clients > 0) && (
            <section className={`${card} space-y-3`}>
              {running && (
                <>
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                    <Loader2 size={18} className="animate-spin text-rose" /> {stageLabel[progress.stage] ?? ''}: {progress.done}/{progress.total} sahifa
                  </p>
                  <div className="h-2 overflow-hidden rounded-full bg-ink/10">
                    <div className="h-full bg-rose transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                  </div>
                  <p className="text-[13px] text-warm-gray">Sahifani yopmang. To&apos;xtatsangiz, keyin qayta ishga tushirib davom ettirish mumkin.</p>
                </>
              )}
              {finished && (
                <p className="flex items-center gap-2 text-[16px] font-semibold text-sage">
                  <CheckCircle2 size={20} /> Ko&apos;chirish tugadi
                </p>
              )}
              <p className="text-[15px] text-ink/80">
                Qo&apos;shildi: <b>{stats.products}</b> mahsulot, <b>{stats.clients}</b> mijoz · Avvaldan bor (o&apos;tkazildi): {stats.skipped}
              </p>
              {errors.length > 0 && (
                <details className="rounded-xl bg-amber-soft/50 p-3 text-[13px] text-ink/80">
                  <summary className="cursor-pointer font-medium">Muammolar ({errors.length})</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    {errors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}

          {error && <p className="px-2 text-sm text-red-700">{error}</p>}

          {running ? (
            <button type="button" onClick={() => (stopRef.current = true)} className="h-14 w-full rounded-2xl bg-ink/[0.06] text-[17px] font-semibold text-ink/80">
              To&apos;xtatish
            </button>
          ) : (
            <button
              type="button"
              onClick={run}
              disabled={!withProducts && !withClients}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-50"
            >
              <ArrowRightLeft size={20} /> {finished ? 'Qayta ishga tushirish' : "Ko'chirishni boshlash"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
