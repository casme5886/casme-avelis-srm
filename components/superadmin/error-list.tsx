'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Trash2 } from 'lucide-react';
import { clearAppErrorsAction } from '@/lib/actions/support';
import { confirmDialog } from '@/components/ui/confirm-dialog';

type Err = { id: string; tenant_name: string; path: string | null; message: string | null; digest: string | null; user_agent: string | null; created_at: string };

const when = (d: string) =>
  new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Texnik xabarni oddiy tilga o'giradi */
function explain(msg: string | null) {
  const m = msg ?? '';
  if (/Server Components render/i.test(m)) return 'Sahifa serverda ochilmadi (sabab Merko server logida, digest raqami bo‘yicha). Ko‘pincha yangilanish (deploy) paytida bir martalik bo‘ladi.';
  if (/ChunkLoadError|Loading chunk|dynamically imported module/i.test(m)) return 'Yangilanishdan keyin brauzer eski faylni so‘radi — sahifa o‘zi qayta yuklanadi.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Internet uzilgan yoki server javob bermagan.';
  if (/Hydration|did not match/i.test(m)) return 'Sahifa brauzerda serverdagidan farqli chizildi (odatda zararsiz).';
  return null;
}

export function ErrorList({ errors }: { errors: Err[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; items: Err[] }>();
    for (const e of errors) {
      const key = `${e.message ?? ''}|${e.path ?? ''}|${e.tenant_name}|${e.digest ?? ''}`;
      const g = map.get(key) ?? { key, items: [] };
      g.items.push(e);
      map.set(key, g);
    }
    return [...map.values()];
  }, [errors]);
  const last = errors[0]?.created_at;
  const fresh = last ? Date.now() - Date.parse(last) < 24 * 3600e3 : false;

  const clear = (ids?: string[]) =>
    start(async () => {
      if (!ids && !(await confirmDialog('Ro‘yxat tozalanadi. Yangi xatolar paydo bo‘lsa yana shu yerda chiqadi.', { title: 'Barcha xatolar o‘chirilsinmi?', confirmText: 'Tozalash' }))) return;
      await clearAppErrorsAction(ids);
      router.refresh();
    });

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-[20px] bg-surface px-5 py-3.5">
        <span className={`h-2.5 w-2.5 rounded-full ${errors.length === 0 ? 'bg-sage' : fresh ? 'bg-danger' : 'bg-amber'}`} />
        <p className="flex-1 text-[14px] text-ink">
          {errors.length === 0
            ? 'Xato yo‘q — tizim yaxshi ishlayapti 🎉'
            : `${errors.length} ta xato, ${groups.length} xil · oxirgisi ${when(last!)}${fresh ? '' : ' (24 soatdan beri yangi xato yo‘q)'}`}
        </p>
        {errors.length > 0 && (
          <button type="button" disabled={pending} onClick={() => clear()} className="flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.06] px-3.5 text-[13px] font-semibold text-ink disabled:opacity-50">
            <Trash2 size={14} /> Hammasini tozalash
          </button>
        )}
      </div>

      {groups.length > 0 && (
        <div className="overflow-hidden rounded-[24px] bg-surface">
          {groups.map((g) => {
            const e = g.items[0];
            const hint = explain(e.message);
            const isOpen = open === g.key;
            return (
              <div key={g.key} className="border-t border-ink/[0.06] px-5 py-3.5 first:border-t-0">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 min-w-[34px] rounded-full bg-danger/[0.1] px-2 py-0.5 text-center text-[12px] font-bold text-danger">×{g.items.length}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold text-ink">
                      {e.tenant_name || '—'} · <span className="font-data text-rose">{e.path || '/'}</span>
                    </p>
                    {hint && <p className="mt-0.5 text-[13.5px] text-ink/80">{hint}</p>}
                    <p className="mt-0.5 text-[12px] text-warm-gray">
                      {g.items.length > 1 ? `${when(g.items[g.items.length - 1].created_at)} — ${when(e.created_at)}` : when(e.created_at)}
                      {e.digest ? ` · digest ${e.digest}` : ''}
                    </p>
                    {isOpen && (
                      <div className="mt-2 space-y-1 rounded-xl bg-ink/[0.03] p-3">
                        <p className="break-words text-[12.5px] text-danger">{e.message || "Noma'lum xato"}</p>
                        {e.user_agent && <p className="break-words text-[11.5px] text-warm-gray">{e.user_agent}</p>}
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={() => setOpen(isOpen ? null : g.key)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-ink/[0.05]" aria-label="Batafsil">
                    <ChevronDown size={16} className={`transition ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <button type="button" disabled={pending} onClick={() => clear(g.items.map((x) => x.id))} className="flex h-8 w-8 items-center justify-center rounded-full text-warm-gray hover:bg-ink/[0.05] hover:text-danger" aria-label="O'chirish">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
