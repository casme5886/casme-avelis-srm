'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { ChevronLeft, CheckCircle2, Search, Phone, ExternalLink } from 'lucide-react';
import { ChatWindow } from '@/components/support/chat-window';
import { AiDraftCard } from '@/components/superadmin/ai-draft-card';
import { getChatAction, listChatThreadsAction, resolveChatAction, sendMerkoChatAction, type ChatThread } from '@/lib/actions/support-chat';

const TZ = 'Asia/Tashkent';
function when(d: string) {
  const dt = new Date(d);
  const today = dt.toLocaleDateString('ru-RU', { timeZone: TZ }) === new Date().toLocaleDateString('ru-RU', { timeZone: TZ });
  return today ? dt.toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : dt.toLocaleDateString('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit' });
}

/** Bosh admin: bizneslar bilan chatlar (messenjer ko'rinishi) */
export function SuperChat({ initial, initialChat = null }: { initial: ChatThread[]; initialChat?: string | null }) {
  const [threads, setThreads] = useState(() =>
    initialChat && !initial.some((t) => t.tenant_id === initialChat)
      ? [{ tenant_id: initialChat, tenant_name: 'Yangi suhbat', last_body: '', last_at: new Date().toISOString(), last_from_merko: true, waiting: 0, open: false }, ...initial]
      : initial,
  );
  const [cur, setCur] = useState<string | null>(initialChat);
  const [q, setQ] = useState('');
  const [f, setF] = useState<'all' | 'waiting' | 'open'>('all');
  const [info, setInfo] = useState<{ name: string; contact_phone: string | null; plan_name: string | null } | null>(null);
  const [pending, start] = useTransition();

  const reloadList = useCallback(
    () =>
      listChatThreadsAction()
        .then((list) => setThreads((prev) => [...prev.filter((p) => p.tenant_name === 'Yangi suhbat' && !list.some((x) => x.tenant_id === p.tenant_id)), ...list]))
        .catch(() => null),
    [],
  );
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) void reloadList();
    }, 10000);
    return () => clearInterval(t);
  }, [reloadList]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return threads.filter((t) => (f === 'waiting' ? t.waiting > 0 : f === 'open' ? t.open : true) && (!s || t.tenant_name.toLowerCase().includes(s) || t.last_body.toLowerCase().includes(s)));
  }, [threads, q, f]);
  const thread = threads.find((t) => t.tenant_id === cur);

  const load = useCallback(async () => {
    if (!cur) return [];
    const r = await getChatAction(cur);
    setInfo(r.tenant);
    return r.messages;
  }, [cur]);
  const send = useCallback(
    async (text: string) => {
      const r = await sendMerkoChatAction(cur!, text);
      void reloadList();
      return r;
    },
    [cur, reloadList],
  );

  return (
    <div className="grid h-[calc(100dvh-210px)] min-h-[520px] overflow-hidden rounded-[24px] bg-surface lg:h-[calc(100dvh-190px)] lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* Suhbatlar ro'yxati */}
      <section className={`min-h-0 flex-col border-r border-ink/[0.06] ${cur ? 'hidden lg:flex' : 'flex'}`}>
        <div className="space-y-2 border-b border-ink/[0.06] p-3">
          <label className="flex h-10 items-center gap-2 rounded-full bg-ink/[0.05] px-3.5">
            <Search size={16} className="text-warm-gray" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Biznes yoki xabar" className="w-full bg-transparent text-[14.5px] outline-none" />
          </label>
          <div className="flex gap-1">
            {(
              [
                ['all', 'Hammasi'],
                ['waiting', 'Javob kutyapti'],
                ['open', 'Ochiq'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setF(k)} className={`h-8 flex-1 rounded-full text-[13px] font-medium ${f === k ? 'bg-rose/[0.1] text-rose' : 'text-ink/60'}`}>
                {l}
                {k === 'waiting' && threads.filter((t) => t.waiting > 0).length ? ` · ${threads.filter((t) => t.waiting > 0).length}` : ''}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {shown.length === 0 && <p className="px-5 py-10 text-center text-[14px] text-warm-gray">Suhbat yo&apos;q</p>}
          {shown.map((t) => (
            <button
              key={t.tenant_id}
              type="button"
              onClick={() => {
                setCur(t.tenant_id);
                setInfo(null);
              }}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left ${cur === t.tenant_id ? 'bg-rose/[0.07]' : 'hover:bg-ink/[0.025]'}`}
            >
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose text-[16px] font-semibold text-white">
                {t.tenant_name.slice(0, 2).toUpperCase()}
                {!t.open && <CheckCircle2 size={16} className="absolute -bottom-0.5 -right-0.5 rounded-full bg-surface text-sage" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{t.tenant_name}</span>
                  <span className={`shrink-0 text-[12px] ${t.waiting ? 'font-semibold text-rose' : 'text-warm-gray'}`}>{when(t.last_at)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-warm-gray">
                    {t.last_from_merko ? 'Siz: ' : ''}
                    {t.last_body || '—'}
                  </span>
                  {t.waiting > 0 && <span className="min-w-[20px] shrink-0 rounded-full bg-rose px-1.5 text-center text-[12px] font-bold leading-[20px] text-white">{t.waiting}</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Chat */}
      <section className={`min-h-0 flex-col ${cur ? 'flex' : 'hidden lg:flex'}`}>
        {!cur || !thread ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-warm-gray">
            <span className="text-4xl">💬</span>
            <p className="text-[15px]">Chapdan suhbatni tanlang</p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-ink/[0.06] px-3 py-2.5 sm:px-4">
              <button type="button" onClick={() => setCur(null)} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-ink/[0.05] lg:hidden" aria-label="Orqaga">
                <ChevronLeft size={22} />
              </button>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose text-[14px] font-semibold text-white">{thread.tenant_name.slice(0, 2).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold text-ink">{info?.name ?? thread.tenant_name}</span>
                <span className="block truncate text-[12.5px] text-warm-gray">
                  {info?.plan_name ? `${info.plan_name} tarif` : ''}
                  {info?.contact_phone ? ` · ${info.contact_phone}` : ''}
                </span>
              </span>
              {info?.contact_phone && (
                <a href={`tel:${info.contact_phone}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.05] text-ink" aria-label="Qo'ng'iroq">
                  <Phone size={16} />
                </a>
              )}
              <Link href={`/superadmin/${thread.tenant_id}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.05] text-ink" aria-label="Biznes sahifasi">
                <ExternalLink size={16} />
              </Link>
              {thread.open && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await resolveChatAction(thread.tenant_id);
                      await reloadList();
                    })
                  }
                  className="hidden h-9 items-center gap-1 rounded-full bg-sage/[0.12] px-3 text-[13px] font-semibold text-sage sm:flex"
                >
                  <CheckCircle2 size={15} /> Hal bo&apos;ldi
                </button>
              )}
            </div>
            <AiDraftCard key={`d-${cur}`} tenantId={cur} send={send} />
            <ChatWindow
              key={cur}
              className="flex-1"
              load={load}
              send={send}
              mine={(m) => m.from_merko}
              otherName={(m) => m.author_name || thread.tenant_name}
              emptyTitle={`${thread.tenant_name} bilan suhbat`}
            />
          </>
        )}
      </section>
    </div>
  );
}
