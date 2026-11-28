'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Plus } from 'lucide-react';
import { addLearnVideoAction, deleteLearnVideoAction } from '@/lib/actions/superadmin';
import { useToast } from '@/lib/hooks/use-toast';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { Section, Field, fieldCls } from './tenant-form-bits';

export function VideosManager({ videos }: { videos: { id: string; title: string; youtube_id: string }[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-[28px] font-bold tracking-tight text-ink">O'quv videolari</h1>
        <p className="text-[15px] text-warm-gray">Barcha mijozlarning "O'quv videolar" bo'limida ko'rinadi.</p>
      </div>

      <Section title="Yangi video">
        <Field label="Sarlavha">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: Birinchi sotuvni qilish" className={fieldCls} />
        </Field>
        <Field label="YouTube havolasi">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/..." className={fieldCls} />
        </Field>
        <button
          type="button"
          disabled={pending || !title.trim() || !url.trim()}
          onClick={() =>
            start(async () => {
              const r = await addLearnVideoAction({ title, url });
              if (r.error) showToast(r.error, 'error');
              else {
                setTitle('');
                setUrl('');
                showToast("Qo'shildi", 'success');
                router.refresh();
              }
            })
          }
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
        >
          <Plus size={19} /> Qo'shish
        </button>
      </Section>

      <div className="grid gap-3 sm:grid-cols-2">
        {videos.map((v) => (
          <div key={v.id} className="overflow-hidden rounded-[22px] bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`} alt="" className="aspect-video w-full object-cover" />
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <p className="line-clamp-2 text-[15px] font-semibold text-ink">{v.title}</p>
              <button
                type="button"
                aria-label="O'chirish"
                onClick={async () => {
                  if (!(await confirmDialog(`"${v.title}" o'chirilsinmi?`, { destructive: true, confirmText: "O'chirish" }))) return;
                  start(async () => {
                    const r = await deleteLearnVideoAction(v.id);
                    if (r.error) showToast(r.error, 'error');
                    else router.refresh();
                  });
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger/[0.1] text-danger"
              >
                <Trash2 size={17} />
              </button>
            </div>
          </div>
        ))}
        {videos.length === 0 && <p className="text-warm-gray">Hali video qo'shilmagan.</p>}
      </div>
    </div>
  );
}
