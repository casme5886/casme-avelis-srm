'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Megaphone, Trash2, Wrench } from 'lucide-react';
import { saveAnnouncementAction, deleteAnnouncementAction } from '@/lib/actions/superadmin';
import { Toggle, Segmented, fieldCls } from './tenant-form-bits';

type Item = Awaited<ReturnType<typeof import('@/lib/actions/superadmin').listAnnouncementsAction>>[number];

const LEVELS = [
  { value: 'info', label: 'Xabar' },
  { value: 'success', label: 'Yangilik' },
  { value: 'warning', label: 'Ogohlantirish' },
];

/** ISO → Toshkent vaqti: 05.12.2026 02:00 */
function fmtTk(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3).toISOString();
  return d.slice(0, 10).split('-').reverse().join('.') + ' ' + d.slice(11, 16);
}

export function AnnouncementsManager({ items }: { items: Item[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [level, setLevel] = useState<'info' | 'success' | 'warning'>('success');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [err, setErr] = useState<string | null>(null);
  // Texnik ishlar
  const [mFrom, setMFrom] = useState('');
  const [mTo, setMTo] = useState('');
  const [mNote, setMNote] = useState('');
  const [mErr, setMErr] = useState<string | null>(null);
  const [mOk, setMOk] = useState(false);

  /** datetime-local (Toshkent vaqti) → ISO */
  const tk = (v: string) => (v ? new Date(v + ':00+05:00').toISOString() : '');
  function publishMaintenance() {
    setMErr(null);
    setMOk(false);
    start(async () => {
      const r = await saveAnnouncementAction({ kind: 'maintenance', title: 'Texnik ishlar', body: mNote, level: 'warning', startsAt: tk(mFrom), untilAt: tk(mTo), isActive: true });
      if (r.error) return setMErr(r.error);
      setMFrom('');
      setMTo('');
      setMNote('');
      setMOk(true);
      router.refresh();
    });
  }

  function publish() {
    setErr(null);
    start(async () => {
      const r = await saveAnnouncementAction({ title, body, level, linkUrl, linkText, endsAt, isActive: true });
      if (r.error) return setErr(r.error);
      setTitle('');
      setBody('');
      setLinkUrl('');
      setLinkText('');
      setEndsAt('');
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">E&apos;lonlar</h1>
        <p className="text-[15px] text-warm-gray">Barcha mijozlarning paneli tepasida ko&apos;rinadi. Har kim o&apos;zida yopib qo&apos;yishi mumkin.</p>
      </div>

      <section className="space-y-3 rounded-[24px] bg-surface p-5">
        <p className="flex items-center gap-2 text-[17px] font-semibold text-ink">
          <Wrench size={20} className="text-amber" /> Texnik ishlar ogohlantirishi
        </p>
        <p className="text-[14px] text-warm-gray">
          Server yangilanishi yoki o&apos;chib-yonishidan oldin yuboring. Barcha do&apos;kon egalari va xodimlarining Merko paneli tepasida
          sana-vaqti bilan chiqadi, tugash vaqti o&apos;tgach o&apos;zi yo&apos;qoladi. Vaqt — Toshkent vaqti.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block px-1 text-[12px] text-warm-gray">Boshlanishi</span>
            <input type="datetime-local" value={mFrom} onChange={(e) => setMFrom(e.target.value)} className={fieldCls} />
          </label>
          <label className="block">
            <span className="mb-1 block px-1 text-[12px] text-warm-gray">Tugashi</span>
            <input type="datetime-local" value={mTo} min={mFrom || undefined} onChange={(e) => setMTo(e.target.value)} className={fieldCls} />
          </label>
        </div>
        <input value={mNote} onChange={(e) => setMNote(e.target.value)} placeholder="Izoh (ixtiyoriy): masalan, Server yangilanmoqda" className={fieldCls} />
        {mFrom && mTo && (
          <div className="rounded-2xl bg-amber/[0.14] px-4 py-3 text-[14px] text-ink">
            <b>Mijozlar ko&apos;radi:</b> {mFrom.replace('T', ' ').split(' ')[0].split('-').reverse().join('.')} {mFrom.slice(11)} — {mTo.slice(0, 10) === mFrom.slice(0, 10) ? '' : mTo.slice(0, 10).split('-').reverse().join('.') + ' '}
            {mTo.slice(11)} oralig&apos;ida Merko xizmatida uzilishlar bo&apos;lishi mumkin
          </div>
        )}
        {mErr && <p className="text-[14px] text-danger">{mErr}</p>}
        {mOk && <p className="text-[14px] text-sage">Yuborildi — barcha mijozlarda ko&apos;rinmoqda.</p>}
        <button
          type="button"
          onClick={publishMaintenance}
          disabled={pending || !mFrom || !mTo}
          className="h-12 w-full rounded-full bg-amber text-[16px] font-semibold text-white disabled:opacity-40"
        >
          {pending ? 'Yuborilmoqda…' : 'Barcha mijozlarga yuborish'}
        </button>
      </section>

      <section className="space-y-3 rounded-[24px] bg-surface p-5">
        <p className="flex items-center gap-2 text-[17px] font-semibold text-ink">
          <Megaphone size={20} className="text-rose" /> Yangi e&apos;lon
        </p>
        <Segmented value={level} options={LEVELS} onChange={(v) => setLevel(v as any)} />
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sarlavha: masalan, Kassada yangi imkoniyat" className={fieldCls} />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="Matn (ixtiyoriy)"
          className="w-full rounded-xl bg-ink/[0.06] px-3.5 py-3 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/40"
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="Havola: https://..." className={fieldCls} />
          <input value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Havola matni" className={fieldCls} />
          <label className="block">
            <span className="mb-1 block px-1 text-[12px] text-warm-gray">Qachongacha ko&apos;rinsin (ixtiyoriy)</span>
            <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={fieldCls} />
          </label>
        </div>
        {err && <p className="text-[14px] text-danger">{err}</p>}
        <button
          type="button"
          onClick={publish}
          disabled={pending || title.trim().length < 3}
          className="h-12 w-full rounded-full bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
        >
          {pending ? 'Joylanmoqda…' : 'Hammaga e\'lon qilish'}
        </button>
      </section>

      <div className="space-y-2.5">
        {items.map((a) => (
          <div key={a.id} className={`flex items-start gap-3 rounded-2xl bg-surface p-4 ${a.is_active ? '' : 'opacity-50'}`}>
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold text-ink">{a.kind === 'maintenance' ? '🛠 ' : ''}{a.title}</p>
              {a.kind === 'maintenance' && a.starts_at && a.until_at && (
                <p className="mt-0.5 text-[14px] text-ink/70">
                  {fmtTk(a.starts_at)} — {fmtTk(a.until_at)}
                  {new Date(a.until_at).getTime() < Date.now() ? ' · tugagan' : new Date(a.starts_at).getTime() <= Date.now() ? ' · hozir davom etmoqda' : ''}
                </p>
              )}
              {a.body && <p className="mt-0.5 whitespace-pre-line text-[14px] text-ink/65">{a.body}</p>}
              <p className="mt-1 text-[12px] text-warm-gray">
                {a.kind === 'maintenance' ? 'Texnik ishlar' : LEVELS.find((l) => l.value === a.level)?.label} · {new Date(a.created_at).toLocaleDateString('ru-RU')}
                {a.ends_at ? ` · ${a.ends_at.split('-').reverse().join('.')} gacha` : ''}
              </p>
            </div>
            <Toggle
              checked={a.is_active}
              onChange={(v) =>
                start(async () => {
                  await saveAnnouncementAction({
                    id: a.id,
                    title: a.title,
                    body: a.body ?? undefined,
                    level: a.level,
                    linkUrl: a.link_url ?? undefined,
                    linkText: a.link_text ?? undefined,
                    endsAt: a.ends_at ?? undefined,
                    isActive: v,
                    kind: a.kind === 'maintenance' ? 'maintenance' : 'general',
                    startsAt: a.starts_at ?? undefined,
                    untilAt: a.until_at ?? undefined,
                  });
                  router.refresh();
                })
              }
            />
            <button
              type="button"
              aria-label="O'chirish"
              onClick={() =>
                start(async () => {
                  await deleteAnnouncementAction(a.id);
                  router.refresh();
                })
              }
              className="rounded-full p-1.5 text-danger/70 hover:text-danger"
            >
              <Trash2 size={18} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
