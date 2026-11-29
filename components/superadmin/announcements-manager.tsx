'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Megaphone, Trash2 } from 'lucide-react';
import { saveAnnouncementAction, deleteAnnouncementAction } from '@/lib/actions/superadmin';
import { Toggle, Segmented, fieldCls } from './tenant-form-bits';

type Item = Awaited<ReturnType<typeof import('@/lib/actions/superadmin').listAnnouncementsAction>>[number];

const LEVELS = [
  { value: 'info', label: 'Xabar' },
  { value: 'success', label: 'Yangilik' },
  { value: 'warning', label: 'Ogohlantirish' },
];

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
              <p className="text-[16px] font-semibold text-ink">{a.title}</p>
              {a.body && <p className="mt-0.5 whitespace-pre-line text-[14px] text-ink/65">{a.body}</p>}
              <p className="mt-1 text-[12px] text-warm-gray">
                {LEVELS.find((l) => l.value === a.level)?.label} · {new Date(a.created_at).toLocaleDateString('ru-RU')}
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
