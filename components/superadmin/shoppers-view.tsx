'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Bot, Phone, Search, Store, UserRound, Users, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { formatNumber } from '@/lib/utils/format';
import { getShopperAction, listShoppersAction, type ShopperRow } from '@/lib/actions/superadmin';

type Data = Awaited<ReturnType<typeof listShoppersAction>>;
type Detail = Awaited<ReturnType<typeof getShopperAction>>;

const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' }) : '—');

function Kpi({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[22px] bg-surface p-4">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose/[0.12] text-rose">{icon}</span>
      <p className="mt-3 text-[13px] text-warm-gray">{label}</p>
      <p className="text-[24px] font-bold tabular-nums tracking-tight text-ink">{value}</p>
      {sub ? <p className="text-[12px] text-warm-gray">{sub}</p> : null}
    </div>
  );
}

/** Bosh admin: barcha do'konlarning xaridorlari bitta ro'yxatda */
export function ShoppersView({ initial, initialTenant = '' }: { initial: Data; initialTenant?: string }) {
  const [data, setData] = useState(initial);
  const [rows, setRows] = useState<ShopperRow[]>(initial.rows);
  const [q, setQ] = useState('');
  const [tenantId, setTenantId] = useState(initialTenant);
  const [bot, setBot] = useState<'all' | 'linked' | 'unlinked'>('all');
  const [page, setPage] = useState(0);
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(
      () =>
        start(async () => {
          const r = await listShoppersAction({ q, tenantId: tenantId || undefined, bot, page: 0 });
          setData(r);
          setRows(r.rows);
          setPage(0);
        }),
      q ? 350 : 0,
    );
    return () => clearTimeout(t);
  }, [q, tenantId, bot]);

  const more = () =>
    start(async () => {
      const r = await listShoppersAction({ q, tenantId: tenantId || undefined, bot, page: page + 1 });
      setRows((x) => [...x, ...r.rows]);
      setPage(page + 1);
    });

  useEffect(() => {
    if (!open) return;
    setDetail(null);
    getShopperAction(open).then(setDetail).catch(() => setOpen(null));
  }, [open]);

  const s = data.stats;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Xaridorlar</h1>
        <p className="text-[15px] text-warm-gray">Barcha do‘konlar qo‘shgan mijozlar. Botga telefon raqamini yuborgan xaridor do‘kon mijoziga avtomatik bog‘lanadi.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<Users size={20} />} label="Jami xaridorlar" value={formatNumber(s.people)} sub={`${formatNumber(s.customers)} ta yozuv · ${data.tenants.length} ta do‘kon`} />
        <Kpi icon={<Sparkles size={20} />} label="Yangi (7 kun)" value={formatNumber(s.new7)} />
        <Kpi icon={<Bot size={20} />} label="Botga bog‘langan" value={formatNumber(s.linked)} sub={s.people ? `${Math.round((s.linked / s.people) * 100)}% xaridorlar` : undefined} />
        <Kpi icon={<UserRound size={20} />} label="Botda ro‘yxatdan o‘tgan" value={formatNumber(s.botUsers)} sub="telefon raqamini yuborganlar" />
      </div>

      <div className="flex flex-col gap-2 lg:flex-row">
        <label className="flex h-12 flex-1 items-center gap-2 rounded-2xl bg-surface px-4">
          <Search size={18} className="text-warm-gray" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism yoki telefon raqami" className="w-full bg-transparent text-[15px] outline-none" enterKeyHint="search" />
        </label>
        <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="h-12 rounded-2xl bg-surface px-4 text-[15px] text-ink" aria-label="Do'kon">
          <option value="">Barcha do‘konlar</option>
          {data.tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <div className="flex h-12 gap-1 rounded-2xl bg-surface p-1">
          {(
            [
              ['all', 'Hammasi'],
              ['linked', 'Botda'],
              ['unlinked', 'Botsiz'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setBot(k)} className={`flex-1 rounded-xl px-3 text-[14px] font-medium ${bot === k ? 'bg-rose text-white' : 'text-ink/70'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className={`overflow-hidden rounded-[24px] bg-surface transition-opacity ${pending ? 'opacity-60' : ''}`}>
        <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_110px_120px_100px] gap-3 border-b border-ink/[0.06] px-5 py-3 text-[12px] font-semibold uppercase tracking-wide text-warm-gray lg:grid">
          <span>Xaridor</span>
          <span>Do‘kon</span>
          <span className="text-right">Xaridlar</span>
          <span className="text-right">Summa</span>
          <span className="text-right">Qo‘shilgan</span>
        </div>
        {rows.length === 0 && <p className="px-5 py-10 text-center text-warm-gray">Xaridor topilmadi</p>}
        {rows.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setOpen(c.id)}
            className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-ink/[0.06] px-5 py-3 text-left first:border-t-0 hover:bg-ink/[0.02] lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_110px_120px_100px]"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose/[0.1] text-[14px] font-semibold text-rose">
                {(c.full_name || '?').slice(0, 1).toUpperCase()}
                {c.bot && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#229ED9] text-white" title="Botga bog‘langan">
                    <Bot size={10} />
                  </span>
                )}
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-semibold text-ink">{c.full_name}</span>
                </span>
                <span className="block truncate text-[13px] text-warm-gray">
                  {c.phone || 'raqamsiz'}
                  <span className="lg:hidden"> · {c.stores_list.map((x) => x.name).join(', ')}</span>
                </span>
              </span>
            </span>
            <span className="hidden min-w-0 flex-wrap gap-1 lg:flex">
              {c.stores_list.map((x) => (
                <span key={x.id} className="max-w-full truncate rounded-full bg-rose/[0.08] px-2.5 py-0.5 text-[13px] font-medium text-rose">{x.name}</span>
              ))}
            </span>
            <span className="text-right text-[14px] text-ink lg:block">
              <span className="lg:hidden">{formatNumber(c.spent)} so‘m · </span>
              {c.orders} ta
            </span>
            <span className="hidden text-right text-[14px] font-medium tabular-nums text-ink lg:block">{formatNumber(c.spent)}</span>
            <span className="hidden text-right text-[13px] text-warm-gray lg:block">{d(c.created_at)}</span>
          </button>
        ))}
      </div>
      {rows.length < data.total && (
        <button type="button" onClick={more} disabled={pending} className="mx-auto block h-11 rounded-full bg-surface px-6 text-[14px] font-semibold text-rose disabled:opacity-50">
          {pending ? 'Yuklanmoqda…' : `Yana ko‘rsatish (${rows.length} / ${formatNumber(data.total)})`}
        </button>
      )}

      <Modal isOpen={!!open} onClose={() => setOpen(null)} title="Xaridor" size="md">
        {!detail ? (
          <p className="py-10 text-center text-warm-gray">Yuklanmoqda…</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-rose text-[20px] font-semibold text-white">{(detail.customer.full_name || '?').slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[18px] font-bold text-ink">{detail.customer.full_name}</p>
                <p className="text-[14px] text-warm-gray">{detail.customer.phone || 'raqamsiz'}</p>
              </div>
              {detail.customer.phone && (
                <a href={`tel:${detail.customer.phone}`} className="flex h-10 w-10 items-center justify-center rounded-full bg-ink/[0.06]" aria-label="Qo'ng'iroq">
                  <Phone size={17} />
                </a>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[14px]">
              <div className="rounded-2xl bg-ink/[0.04] p-3">
                <p className="text-[12px] text-warm-gray">Bonus</p>
                <p className="font-semibold">{formatNumber(Number(detail.customer.bonus_balance || 0))}</p>
              </div>
              <div className="rounded-2xl bg-ink/[0.04] p-3">
                <p className="text-[12px] text-warm-gray">Qarz</p>
                <p className={`font-semibold ${Number(detail.customer.total_debt) > 0 ? 'text-danger' : ''}`}>{formatNumber(Number(detail.customer.total_debt || 0))}</p>
              </div>
              <div className="rounded-2xl bg-ink/[0.04] p-3">
                <p className="text-[12px] text-warm-gray">Jinsi / tug‘ilgan</p>
                <p className="font-semibold">
                  {detail.customer.gender || detail.bot?.gender || '—'} · {d(detail.customer.birth_date || detail.bot?.birth_date || null)}
                </p>
              </div>
              <div className="rounded-2xl bg-ink/[0.04] p-3">
                <p className="text-[12px] text-warm-gray">Qo‘shilgan</p>
                <p className="font-semibold">{d(detail.customer.created_at)}</p>
              </div>
            </div>

            <div className={`rounded-2xl p-3 text-[14px] ${detail.bot ? 'bg-[#229ED9]/10' : 'bg-ink/[0.04]'}`}>
              <p className="flex items-center gap-2 font-semibold">
                <Bot size={16} className={detail.bot ? 'text-[#229ED9]' : 'text-warm-gray'} />
                {detail.bot ? (detail.bot.step === 'done' ? 'Botda ro‘yxatdan o‘tgan' : 'Botda ro‘yxatdan o‘tmoqda') : 'Botga kirmagan'}
              </p>
              {detail.bot && (
                <p className="mt-1 text-warm-gray">
                  {detail.bot.full_name || ''}
                  {detail.bot.username ? ` · @${detail.bot.username}` : ''} · {detail.bot.lang === 'ru' ? 'rus tili' : 'o‘zbek tili'} · {d(detail.bot.created_at)}
                </p>
              )}
            </div>

            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-warm-gray">
                <Store size={14} /> Qaysi do‘konlarda mijoz ({detail.stores.length})
              </p>
              <div className="divide-y divide-ink/[0.06] rounded-2xl bg-ink/[0.03]">
                {detail.stores.map((s: any) => (
                  <Link key={s.id} href={`/superadmin/${s.tenant_id}`} className="flex items-center justify-between px-3 py-2.5 text-[14px]">
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">{s.tenant_name}</span>
                      <span className="block text-[12px] text-warm-gray">do‘kondagi ismi: {s.full_name}</span>
                    </span>
                    <span className="text-warm-gray">
                      bonus {formatNumber(Number(s.bonus_balance || 0))} · {d(s.created_at)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-warm-gray">Oxirgi xaridlar</p>
              {detail.orders.length === 0 ? (
                <p className="text-[14px] text-warm-gray">Hali xarid yo‘q</p>
              ) : (
                <div className="divide-y divide-ink/[0.06] rounded-2xl bg-ink/[0.03]">
                  {detail.orders.map((o: any) => (
                    <div key={o.order_number + o.created_at} className="flex items-center justify-between px-3 py-2 text-[14px]">
                      <span className="text-ink">
                        № {o.order_number} <span className="text-warm-gray">· {d(o.created_at)}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{formatNumber(Number(o.total_amount))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
