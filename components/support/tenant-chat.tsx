'use client';

import { useCallback, useState } from 'react';
import { usePerms } from '@/lib/auth/perms-context';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { ChatWindow } from '@/components/support/chat-window';
import { getMyChatAction, rateAiMessageAction, sendMyChatAction, uploadSupportImageAction } from '@/lib/actions/support-chat';

/** Chat uchun amallar (sahifa, varaq yoki bottom-sheet — hammasi bir xil). */
export function useSupportChat(page: string | null, scope: 'mine' | 'all' = 'mine') {
  const load = useCallback(() => getMyChatAction(scope), [scope]);
  const send = useCallback((t: string) => sendMyChatAction(t, { page }), [page]);
  const upload = useCallback(async (f: File) => {
    const small = await shrink(f).catch(() => f);
    const fd = new FormData();
    fd.append('file', small);
    return uploadSupportImageAction(fd);
  }, []);
  const rate = useCallback((id: string, v: 1 | -1) => rateAiMessageAction(id, v), []);
  return { load, send, upload, rate };
}

/** Biznes tomoni: Merko qo'llab-quvvatlash bilan chat */
export function TenantChat() {
  const router = useRouter();
  const from = useSearchParams().get('from');
  const perms = usePerms();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const { load, send, upload, rate } = useSupportChat(from, scope);
  return (
    <div
      className="mx-auto flex max-w-3xl flex-col overflow-hidden rounded-[24px] bg-surface max-md:fixed max-md:inset-x-2 max-md:z-30 md:h-[calc(100dvh-130px)] md:min-h-[480px]"
      style={{ top: 'calc(env(safe-area-inset-top) + 8px)', bottom: 'calc(max(env(safe-area-inset-bottom), 30px) + 76px)' }}
    >
      {/* Telefonda chat ekranga mahkamlangan: sahifa qimirlamaydi, faqat xabarlar aylanadi */}
      <style>{'@media (max-width: 767px) { [data-topbar] { display: none; } html, body { overscroll-behavior: none; } }'}</style>
      <div data-own-header className="flex items-center gap-3 border-b border-ink/[0.06] px-3 py-3 sm:px-4">
        <button
          type="button"
          onClick={() => {
            // Qayerdan kirgan bo'lsa — o'sha yerga qaytadi (to'g'ridan-to'g'ri ochilgan bo'lsa — Menyu)
            if (from && from.startsWith('/')) router.push(from);
            else if (window.history.length > 1) router.back();
            else router.push('/menu');
          }}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-ink/[0.05]"
          aria-label="Orqaga"
        >
          <ChevronLeft size={22} />
        </button>
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose text-[15px] font-bold text-white">
          M<span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-sage" />
        </span>
        <span className="min-w-0 flex-1">
          <h1 className="truncate text-[16.5px] font-semibold text-ink">Merko yordam</h1>
          <span className="block truncate text-[12.5px] text-warm-gray">AI darhol javob beradi · kerak bo‘lsa operator</span>
        </span>
        {perms.role === 'admin' && (
          <button
            type="button"
            onClick={() => setScope((x) => (x === 'mine' ? 'all' : 'mine'))}
            className={`h-8 shrink-0 rounded-full px-3 text-[12.5px] font-semibold ${scope === 'all' ? 'bg-rose text-white' : 'bg-ink/[0.06] text-ink/70'}`}
            title="Barcha xodimlarning Merko bilan yozishmalari"
          >
            {scope === 'all' ? 'Barcha xodimlar' : 'Mening chatim'}
          </button>
        )}
      </div>
      <ChatWindow
        key={scope}
        className="flex-1"
        load={load}
        send={send}
        mine={(m) => !m.from_merko}
        otherName={() => 'Merko'}
        emptyTitle="Savolingizni yozing — AI yordamchi darhol javob beradi"
        typing="Merko AI yozmoqda…"
        upload={upload}
        rate={rate}
        voice
        quick={['Savolim bor', 'Xatolik topdim', 'Tarifni o‘zgartirmoqchiman', 'Yangi imkoniyat taklif qilaman']}
      />
    </div>
  );
}

/** Telefondagi katta skrinshotni 1600px gacha kichraytiradi (JPEG). */
export async function shrink(f: File): Promise<File> {
  if (!f.type.startsWith('image/') || f.size < 700_000) return f;
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob: Blob = await new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('rasm'))), 'image/jpeg', 0.85));
  return new File([blob], 'screenshot.jpg', { type: 'image/jpeg' });
}
