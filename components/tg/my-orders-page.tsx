'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  MapPin,
  MessageSquare,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  ShoppingBag,
  Store,
  Truck,
  X,
} from 'lucide-react';

import { tgMyShopOrdersAction, tgShopOrderReceivedAction } from '@/lib/actions/telegram-webapp';

type Order = Awaited<ReturnType<typeof tgMyShopOrdersAction>>[number];
type Status = Order['status'];

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/\s/g, ' ');
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const when = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Bugun, ${hm}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Kecha, ${hm}`;
  return `${d.getDate()}-${MONTHS[d.getMonth()]}, ${hm}`;
};
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'hozirgina';
  if (m < 60) return `${m} daq oldin`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} soat oldin`;
  return when(iso);
};

const ACTIVE: Status[] = ['new', 'accepted', 'ready', 'shipped'];

/** Holat ko'rinishi: rang, sarlavha va mijozga tushuntirish. */
function look(o: Order) {
  const del = o.method === 'delivery';
  const post = o.method === 'post';
  const map: Record<Status, { title: string; hint: string; tone: string; dot: string; icon: typeof Clock }> = {
    new: {
      title: 'Tasdiqlash kutilmoqda',
      hint: o.pay === 'card' ? "Do'kon to'lovingizni tekshirmoqda" : "Do'kon buyurtmangizni ko'rib chiqmoqda",
      tone: 'from-amber-400 to-orange-500',
      dot: 'bg-amber-500',
      icon: Clock,
    },
    accepted: {
      title: "Yig'ilmoqda",
      hint: post
        ? 'Buyurtma tasdiqlandi — pochtaga topshirganda xabar beramiz'
        : del
          ? "Buyurtma tasdiqlandi — yo'lga chiqqanda xabar beramiz"
          : "Buyurtma tasdiqlandi — tayyor bo'lganda xabar beramiz",
      tone: 'from-sky-500 to-indigo-500',
      dot: 'bg-sky-500',
      icon: ShoppingBag,
    },
    ready: {
      title: 'Tayyor — olib keting',
      hint: "Do'konga kelib buyurtmangizni oling",
      tone: 'from-violet-500 to-indigo-600',
      dot: 'bg-violet-500',
      icon: Package,
    },
    shipped: {
      title: post ? 'Pochtada' : "Yo'lda",
      hint: post
        ? `${o.taxiService ?? 'Pochta'} orqali ${o.district ?? ''}ga yuborildi`
        : o.taxiService
          ? `${o.taxiService} orqali sizga kelmoqda`
          : 'Kuryer sizga kelmoqda',
      tone: 'from-indigo-500 to-blue-600',
      dot: 'bg-indigo-500',
      icon: Truck,
    },
    done: { title: 'Topshirildi', hint: 'Xaridingiz uchun rahmat!', tone: 'from-emerald-500 to-teal-600', dot: 'bg-emerald-500', icon: PackageCheck },
    cancelled: { title: 'Bekor qilindi', hint: o.reason ? `Sabab: ${o.reason}` : "Do'kon buyurtmani bekor qildi", tone: 'from-rose-500 to-red-600', dot: 'bg-red-500', icon: X },
  };
  return map[o.status];
}

function steps(o: Order): { key: Status; label: string }[] {
  if (o.method === 'post')
    return [
      { key: 'new', label: 'Buyurtma berildi' },
      { key: 'accepted', label: "Tasdiqlandi · yig'ilmoqda" },
      { key: 'shipped', label: 'Pochtaga topshirildi' },
      { key: 'done', label: 'Qabul qilindi' },
    ];
  return o.method === 'delivery'
    ? [
        { key: 'new', label: 'Buyurtma berildi' },
        { key: 'accepted', label: "Tasdiqlandi · yig'ilmoqda" },
        { key: 'shipped', label: "Yo'lga chiqdi" },
        { key: 'done', label: 'Qabul qilindi' },
      ]
    : [
        { key: 'new', label: 'Buyurtma berildi' },
        { key: 'accepted', label: "Tasdiqlandi · yig'ilmoqda" },
        { key: 'ready', label: 'Olib ketishga tayyor' },
        { key: 'done', label: 'Olib ketildi' },
      ];
}

function progress(o: Order) {
  const s = steps(o).map((x) => x.key);
  return Math.max(0, s.indexOf(o.status));
}

function tg() {
  return (typeof window !== 'undefined' ? (window as any).Telegram?.WebApp : null) ?? null;
}
function openLink(url: string) {
  const wa = tg();
  if (/^https:\/\/t\.me\//.test(url) && wa?.openTelegramLink && wa.initData) wa.openTelegramLink(url);
  else if (wa?.openLink && wa.initData) wa.openLink(url);
  else window.open(url, '_blank', 'noopener');
}
function callPhone(phone: string) {
  const d = phone.replace(/\D/g, '');
  if (!d) return;
  const wa = tg();
  if (wa?.openLink && wa.initData) wa.openLink(`${window.location.origin}/call?p=${d}`);
  else window.location.href = `tel:+${d}`;
}
function haptic(kind: 'light' | 'success' | 'error' = 'light') {
  const h = tg()?.HapticFeedback;
  if (!h) return;
  if (kind === 'light') h.impactOccurred?.('light');
  else h.notificationOccurred?.(kind);
}
const prettyPhone = (p: string) => {
  const d = p.replace(/\D/g, '');
  return d.length === 12 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : p;
};

function Thumbs({ items, size = 44 }: { items: Order['items']; size?: number }) {
  const shown = items.slice(0, 3);
  return (
    <span className="flex shrink-0 items-center">
      {shown.map((i, k) => (
        <span
          key={k}
          className="overflow-hidden rounded-[12px] border-2 border-surface bg-porcelain"
          style={{ width: size, height: size, marginLeft: k ? -size * 0.42 : 0, zIndex: 3 - k }}
        >
          {i.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={i.image} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-warm-gray">
              <Package size={size * 0.4} />
            </span>
          )}
        </span>
      ))}
      {items.length > 3 && <span className="ml-1 text-[12px] font-semibold text-warm-gray">+{items.length - 3}</span>}
    </span>
  );
}

function StoreLogo({ o, size = 40 }: { o: Order; size?: number }) {
  return o.storeInfo?.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={o.storeInfo.logo} alt="" className="shrink-0 rounded-[12px] object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="flex shrink-0 items-center justify-center rounded-[12px] bg-rose/10 text-rose" style={{ width: size, height: size }}>
      <Store size={size * 0.45} />
    </span>
  );
}

function OrderCard({ o, onOpen }: { o: Order; onOpen: () => void }) {
  const l = look(o);
  const active = ACTIVE.includes(o.status);
  const total = steps(o).length - 1;
  return (
    <button type="button" onClick={onOpen} className="w-full rounded-[24px] bg-surface p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-transform active:scale-[0.985]">
      <div className="flex items-center gap-3">
        <StoreLogo o={o} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold text-ink">{o.store}</p>
          <p className="text-[13px] text-warm-gray">
            #{o.number} · {when(o.created_at)}
          </p>
        </div>
        <ChevronRight size={18} className="shrink-0 text-ink/25" />
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5">
          {active && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${l.dot}`} />}
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${l.dot}`} />
        </span>
        <span className="text-[15px] font-semibold text-ink">{l.title}</span>
        <span className="ml-auto text-[12px] text-warm-gray">{ago(o.updated_at)}</span>
      </div>

      {active && (
        <div className="mt-2.5 flex gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < progress(o) ? `bg-gradient-to-r ${l.tone}` : i === progress(o) ? 'bg-ink/15' : 'bg-ink/[0.07]'}`} />
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink/[0.06] pt-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <Thumbs items={o.items} size={38} />
          <span className="truncate text-[13px] text-warm-gray">
            {o.count} ta · {o.method === 'post' ? 'Pochta' : o.method === 'delivery' ? 'Yetkazish' : 'Olib ketish'}
          </span>
        </span>
        <span className="shrink-0 font-data text-[16px] font-bold text-ink">{fmt(o.total)} so&apos;m</span>
      </div>
    </button>
  );
}

function Section({ title, children, right }: { title?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="rounded-[24px] bg-surface p-4">
      {title && (
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[15px] font-bold text-ink">{title}</p>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

function Row({ icon: Icon, label, value, onClick }: { icon: typeof Clock; label: string; value: React.ReactNode; onClick?: () => void }) {
  const C = onClick ? 'button' : 'div';
  return (
    <C type={onClick ? 'button' : undefined} onClick={onClick} className="flex w-full items-start gap-3 py-2 text-left">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/60">
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] text-warm-gray">{label}</span>
        <span className={`block break-words text-[15px] ${onClick ? 'font-semibold text-rose' : 'text-ink'}`}>{value}</span>
      </span>
      {onClick && <ChevronRight size={16} className="mt-2 shrink-0 text-ink/25" />}
    </C>
  );
}

function OrderDetail({ o, onBack, onChanged }: { o: Order; onBack: () => void; onChanged: () => void }) {
  const l = look(o);
  const Icon = l.icon;
  const s = steps(o);
  const cur = o.status === 'cancelled' ? -1 : progress(o);
  const canReceive = o.status === 'shipped' || o.status === 'ready';
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const st = o.storeInfo;

  async function received() {
    setBusy(true);
    setErr('');
    const r = await tgShopOrderReceivedAction(((window as any).Telegram?.WebApp?.initData as string) ?? '', o.id).catch(() => ({ error: 'Tarmoq xatosi' }));
    setBusy(false);
    if ('error' in r) {
      setErr(r.error ?? 'Xatolik');
      haptic('error');
      return;
    }
    haptic('success');
    setConfirm(false);
    onChanged();
  }

  const yandexTo = (lat: number, lng: number) => `https://yandex.uz/maps/?rtext=~${lat},${lng}&rtt=auto`;

  return (
    <div className="space-y-3 pb-32">
      <button type="button" onClick={onBack} className="-ml-1 flex items-center gap-0.5 text-[16px] font-medium text-rose">
        <ChevronLeft size={22} /> Buyurtmalarim
      </button>

      {/* Holat */}
      <div className={`relative overflow-hidden rounded-[28px] bg-gradient-to-br ${l.tone} p-5 text-white shadow-lg`}>
        <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-12 right-10 h-28 w-28 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-2 text-[13px] font-medium text-white/80">
          <span>
            #{o.number} · {o.store}
          </span>
        </div>
        <div className="relative mt-3 flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <Icon size={26} />
          </span>
          <div className="min-w-0">
            <p className="text-[24px] font-bold leading-tight">{l.title}</p>
            <p className="text-[14px] leading-snug text-white/85">{l.hint}</p>
          </div>
        </div>
        <p className="relative mt-3 text-[12px] text-white/70">Yangilandi: {when(o.updated_at)}</p>
      </div>

      {/* Pochta */}
      {o.method === 'post' && (
        <Section>
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-500 text-[24px]">📮</span>
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-bold text-ink">{o.taxiService || 'Pochta'}</p>
              <p className="text-[13px] text-warm-gray">
                {o.region}, {o.district}
              </p>
            </div>
          </div>
          {o.track ? (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(o.track!).catch(() => null);
                haptic('success');
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="mt-3 flex w-full items-center justify-between rounded-2xl bg-ink/[0.04] px-4 py-3 text-left"
            >
              <span>
                <span className="block text-[12px] text-warm-gray">Trek raqami</span>
                <span className="block font-data text-[18px] font-bold tracking-wide text-ink">{o.track}</span>
              </span>
              <span className="text-[13px] font-semibold text-rose">{copied ? 'Nusxalandi ✓' : 'Nusxa'}</span>
            </button>
          ) : (
            <p className="mt-3 text-[13px] text-warm-gray">
              {o.status === 'shipped' ? "Trek raqami hali qo'shilmagan." : "Pochtaga topshirilgach, trek raqami shu yerda ko'rinadi."}
            </p>
          )}
          {o.status === 'shipped' && o.pay === 'cash' && (
            <p className="mt-3 rounded-2xl bg-amber-50 px-3 py-2.5 text-[14px] text-amber-800">
              💵 Pochtada olganda to&apos;lov: <b>{fmt(o.total)} so&apos;m</b>
            </p>
          )}
        </Section>
      )}

      {/* Taksi */}
      {o.method === 'delivery' && (o.status === 'shipped' || (o.status === 'done' && o.taxiService)) && (
        <Section>
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-[24px]">🚕</span>
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-bold text-ink">{o.taxiService || 'Taksi'}</p>
              <p className="text-[13px] text-warm-gray">
                {o.status === 'shipped' ? (o.taxiUrl ? "Taksi qayerdaligini xaritada kuzating" : "Do'kon kuzatish havolasini hali qo'shmadi") : 'Shu taksi orqali yetkazildi'}
              </p>
            </div>
          </div>
          {o.status === 'shipped' && o.taxiUrl && (
            <button
              type="button"
              onClick={() => {
                haptic();
                openLink(o.taxiUrl!);
              }}
              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-[16px] font-semibold text-white active:scale-[0.98]"
            >
              <Navigation size={18} /> Taksini kuzatish
            </button>
          )}
          {o.taxiFee > 0 && (
            <p className="mt-3 rounded-2xl bg-ink/[0.04] px-3 py-2.5 text-[14px] text-ink">
              🚕 Taksi narxi: <b>{fmt(o.taxiFee)} so&apos;m</b> — haydovchiga o&apos;zingiz to&apos;laysiz
            </p>
          )}
          {o.status === 'shipped' && o.pay === 'cash' && (
            <p className="mt-3 rounded-2xl bg-amber-50 px-3 py-2.5 text-[14px] text-amber-800">
              💵 Buyurtma uchun kuryerga naqd: <b>{fmt(o.total)} so&apos;m</b>
            </p>
          )}
        </Section>
      )}

      {/* Bosqichlar */}
      {o.status !== 'cancelled' && (
        <Section title="Buyurtma holati">
          <ol>
            {s.map((x, i) => {
              const done = i < cur || (i === cur && o.status === 'done');
              const now = i === cur && o.status !== 'done';
              const t = (o.log as Record<string, string | undefined>)[x.key];
              return (
                <li key={x.key} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < s.length - 1 && <span className={`absolute left-[13px] top-7 h-[calc(100%-20px)] w-0.5 ${i < cur ? 'bg-emerald-500' : 'bg-ink/10'}`} />}
                  <span
                    className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      done ? 'bg-emerald-500 text-white' : now ? `bg-gradient-to-br ${l.tone} text-white ring-4 ring-indigo-500/15` : 'bg-ink/[0.07] text-ink/30'
                    }`}
                  >
                    {done ? <Check size={15} strokeWidth={3} /> : <span className="h-2 w-2 rounded-full bg-current" />}
                  </span>
                  <span className="pt-0.5">
                    <span className={`block text-[15px] ${done || now ? 'font-semibold text-ink' : 'text-warm-gray'}`}>{x.label}</span>
                    {(done || now) && t && <span className="block text-[12px] text-warm-gray">{when(t)}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </Section>
      )}

      {o.status === 'cancelled' && (
        <div className="rounded-[24px] border border-red-200 bg-red-50 p-4">
          <p className="text-[15px] font-semibold text-red-700">Buyurtma bekor qilindi</p>
          <p className="mt-1 text-[14px] text-red-700/80">{o.reason ? `Sabab: ${o.reason}` : "Do'kon sabab ko'rsatmadi"}</p>
          {o.pay === 'card' && <p className="mt-2 text-[13px] text-red-700/70">To&apos;lov qaytarilishi bo&apos;yicha do&apos;kon siz bilan bog&apos;lanadi.</p>}
        </div>
      )}

      {/* Mahsulotlar */}
      <Section title="Mahsulotlar" right={<span className="text-[13px] text-warm-gray">{o.count} ta</span>}>
        <div className="space-y-3">
          {o.items.map((i, k) => (
            <div key={k} className="flex items-center gap-3">
              <span className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-porcelain">
                {i.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-warm-gray">
                    <Package size={20} />
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">{i.name}</span>
                <span className="block text-[13px] text-warm-gray">
                  {i.qty} × {fmt(i.price)}
                </span>
              </span>
              <span className="shrink-0 font-data text-[14px] font-semibold text-ink">{fmt(i.price * i.qty)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-1.5 border-t border-dashed border-ink/10 pt-3 text-[14px]">
          <div className="flex justify-between text-warm-gray">
            <span>Mahsulotlar</span>
            <span className="font-data">{fmt(o.subtotal)} so&apos;m</span>
          </div>
          {o.method === 'post' && (
            <div className="flex justify-between text-warm-gray">
              <span>Pochta</span>
              <span className="font-data">{o.deliveryFee > 0 ? `${fmt(o.deliveryFee)} so'm` : 'Pochtada to\'lanadi'}</span>
            </div>
          )}
          {o.method === 'delivery' && (
            <div className="flex justify-between text-warm-gray">
              <span>Yetkazish{o.distanceKm ? ` · ${o.distanceKm} km` : ''}</span>
              <span className="font-data">{o.deliveryFee > 0 ? `${fmt(o.deliveryFee)} so'm` : o.taxiFee > 0 ? 'Taksiga alohida' : 'Taksi narxida'}</span>
            </div>
          )}
          {o.taxiFee > 0 && (
            <div className="flex justify-between text-warm-gray">
              <span>🚕 Taksi (haydovchiga o&apos;zingiz)</span>
              <span className="font-data">{fmt(o.taxiFee)} so&apos;m</span>
            </div>
          )}
          <div className="flex justify-between pt-1 text-[17px] font-bold text-ink">
            <span>Jami</span>
            <span className="font-data">{fmt(o.total)} so&apos;m</span>
          </div>
        </div>
      </Section>

      {/* Ma'lumotlar */}
      <Section title="Ma'lumotlar">
        <div className="divide-y divide-ink/[0.05]">
          <Row icon={o.pay === 'cash' ? Banknote : CreditCard} label="To'lov" value={o.pay === 'cash' ? 'Naqd pul' : "Karta (o'tkazma)"} />
          <Row
            icon={o.method === 'post' ? Package : o.method === 'delivery' ? Truck : Store}
            label="Olish usuli"
            value={o.method === 'post' ? `Pochta orqali${o.taxiService ? ` · ${o.taxiService}` : ''} · ${o.postDoor ? 'uygacha' : 'punktgacha'}` : o.method === 'delivery' ? 'Yetkazib berish' : "Do'kondan olib ketish"}
          />
          {o.method === 'post' && (
            <Row icon={MapPin} label="Manzil" value={[`${o.region ?? ''}, ${o.district ?? ''}`, o.address].filter(Boolean).join(' · ')} />
          )}
          {o.method === 'delivery' && (o.address || o.lat != null) && (
            <Row
              icon={MapPin}
              label="Manzil"
              value={o.address || 'Xaritada ko\'rish'}
              onClick={o.lat != null && o.lng != null ? () => openLink(`https://yandex.uz/maps/?pt=${o.lng},${o.lat}&z=17&l=map`) : undefined}
            />
          )}
          {o.phone && <Row icon={Phone} label="Telefon" value={prettyPhone(o.phone) + (o.extraPhone ? `, ${prettyPhone(o.extraPhone)}` : '')} />}
          {o.comment && <Row icon={MessageSquare} label="Izoh" value={o.comment} />}
          <Row icon={Clock} label="Buyurtma vaqti" value={when(o.created_at)} />
        </div>
      </Section>

      {/* Do'kon */}
      <Section>
        <div className="flex items-center gap-3">
          <StoreLogo o={o} size={46} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-bold text-ink">{o.store}</p>
            {st?.address && <p className="truncate text-[13px] text-warm-gray">{st.address}</p>}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!st?.phone}
            onClick={() => st?.phone && callPhone(st.phone)}
            className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-rose/[0.08] text-[15px] font-semibold text-rose disabled:opacity-40"
          >
            <Phone size={17} /> Qo&apos;ng&apos;iroq
          </button>
          <button
            type="button"
            disabled={st?.lat == null || st?.lng == null}
            onClick={() => st?.lat != null && st?.lng != null && openLink(yandexTo(st.lat, st.lng))}
            className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-rose/[0.08] text-[15px] font-semibold text-rose disabled:opacity-40"
          >
            <Navigation size={17} /> Yo&apos;l
          </button>
        </div>
      </Section>

      {/* Qabul qildim */}
      {canReceive && (
        <div className="fixed inset-x-0 bottom-0 z-40 bg-porcelain/90 px-4 pt-3 backdrop-blur-xl" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}>
          <div className="mx-auto max-w-md">
            {err && <p className="mb-2 text-center text-[13px] text-danger">{err}</p>}
            {!confirm ? (
              <button
                type="button"
                onClick={() => {
                  haptic();
                  setConfirm(true);
                }}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-[17px] font-bold text-white shadow-lg shadow-emerald-500/25 active:scale-[0.98]"
              >
                <PackageCheck size={21} /> Buyurtmani qabul qildim
              </button>
            ) : (
              <div className="rounded-2xl bg-surface p-3 shadow-lg">
                <p className="mb-2.5 text-center text-[14px] text-ink">Mahsulotlarni to&apos;liq oldingizmi?</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setConfirm(false)} className="h-12 rounded-xl bg-ink/[0.06] text-[15px] font-semibold text-ink">
                    Hali yo&apos;q
                  </button>
                  <button type="button" disabled={busy} onClick={received} className="h-12 rounded-xl bg-emerald-500 text-[15px] font-bold text-white disabled:opacity-60">
                    {busy ? 'Saqlanmoqda…' : 'Ha, oldim'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Mini App: «Buyurtmalarim» — botdagi tugmadan ochiladigan alohida sahifa. */
export function MyOrdersPage({ ready }: { ready: boolean }) {
  const [rows, setRows] = useState<Order[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<'active' | 'history'>('active');

  const load = useCallback(async () => {
    const r = await tgMyShopOrdersAction(((window as any).Telegram?.WebApp?.initData as string) ?? '').catch(() => null);
    if (r) setRows(r);
    else setRows((x) => x ?? []);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const wa = tg();
    wa?.ready?.();
    wa?.expand?.();
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) setOpenId(id);
    void load();
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 15000);
    const vis = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ready, load]);

  const active = useMemo(() => (rows ?? []).filter((o) => ACTIVE.includes(o.status)), [rows]);
  const history = useMemo(() => (rows ?? []).filter((o) => !ACTIVE.includes(o.status)), [rows]);
  useEffect(() => {
    if (rows && !active.length && history.length) setTab('history');
  }, [rows, active.length, history.length]);

  const open = rows?.find((o) => o.id === openId) ?? null;

  // Telegram «orqaga» tugmasi: buyurtma ichida — ro'yxatga, ro'yxatda — kabinetga
  useEffect(() => {
    if (!ready) return;
    const wa = tg();
    const back = () => {
      if (openId) {
        setOpenId(null);
        window.history.replaceState(null, '', '/c/orders');
      } else window.location.href = '/c';
    };
    wa?.BackButton?.show?.();
    wa?.BackButton?.onClick?.(back);
    return () => {
      wa?.BackButton?.offClick?.(back);
    };
  }, [ready, openId]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [openId]);

  if (open)
    return (
      <OrderDetail
        o={open}
        onBack={() => {
          setOpenId(null);
          window.history.replaceState(null, '', '/c/orders');
        }}
        onChanged={load}
      />
    );

  const list = tab === 'active' ? active : history;
  return (
    <div className="space-y-4">
      <div>
        <a href="/c" className="-ml-1 flex w-fit items-center gap-0.5 text-[16px] font-medium text-rose">
          <ChevronLeft size={22} /> Kabinet
        </a>
        <h1 className="mt-2 text-[30px] font-bold leading-tight text-ink">Buyurtmalarim</h1>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-ink/[0.06] p-1">
        {(
          [
            ['active', 'Faol', active.length],
            ['history', 'Tarix', history.length],
          ] as const
        ).map(([k, label, n]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-[15px] font-semibold transition-colors ${tab === k ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
          >
            {label}
            {n > 0 && <span className={`rounded-full px-1.5 text-[12px] ${tab === k ? 'bg-rose text-white' : 'bg-ink/10 text-ink/60'}`}>{n}</span>}
          </button>
        ))}
      </div>

      {!rows && (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-[24px] bg-surface" />
          ))}
        </div>
      )}

      {rows && !list.length && (
        <div className="rounded-[24px] bg-surface px-6 py-10 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose/[0.08] text-rose">
            <ShoppingBag size={28} />
          </span>
          <p className="mt-4 text-[17px] font-semibold text-ink">{tab === 'active' ? "Faol buyurtma yo'q" : "Tarix hozircha bo'sh"}</p>
          <p className="mt-1 text-[14px] text-warm-gray">Merko do&apos;konlaridan buyurtma bering — holatini shu yerda kuzatasiz.</p>
          <a href="/c?tab=stores" className="mt-5 inline-flex h-11 items-center rounded-2xl bg-rose px-5 text-[15px] font-semibold text-white">
            Do&apos;konlarga o&apos;tish
          </a>
        </div>
      )}

      <div className="space-y-3">
        {list.map((o) => (
          <OrderCard
            key={o.id}
            o={o}
            onOpen={() => {
              haptic();
              setOpenId(o.id);
              window.history.replaceState(null, '', `/c/orders?id=${o.id}`);
            }}
          />
        ))}
      </div>
    </div>
  );
}
