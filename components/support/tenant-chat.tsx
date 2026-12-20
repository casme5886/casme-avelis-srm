'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { ChatWindow } from '@/components/support/chat-window';
import { getMyChatAction, sendMyChatAction } from '@/lib/actions/support-chat';

/** Biznes tomoni: Merko qo'llab-quvvatlash bilan chat */
export function TenantChat() {
  const router = useRouter();
  const load = useCallback(() => getMyChatAction(), []);
  const send = useCallback((t: string) => sendMyChatAction(t), []);
  return (
    <div className="mx-auto flex h-[calc(100dvh-170px)] min-h-[480px] max-w-3xl flex-col overflow-hidden rounded-[24px] bg-surface md:h-[calc(100dvh-130px)]">
      <div data-own-header className="flex items-center gap-3 border-b border-ink/[0.06] px-3 py-3 sm:px-4">
        <button
          type="button"
          onClick={() => {
            // Qayerdan kirgan bo'lsa — o'sha yerga qaytadi (to'g'ridan-to'g'ri ochilgan bo'lsa — Menyu)
            const fromApp = typeof document !== 'undefined' && document.referrer.startsWith(location.origin);
            if (window.history.length > 1 && fromApp) router.back();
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
          <h1 className="truncate text-[16.5px] font-semibold text-ink">Merko qo‘llab-quvvatlash</h1>
          <span className="block text-[12.5px] text-warm-gray">AI yordamchi darhol javob beradi · kerak bo‘lsa operator qo‘shiladi</span>
        </span>
      </div>
      <ChatWindow
        className="flex-1"
        load={load}
        send={send}
        mine={(m) => !m.from_merko}
        otherName={() => 'Merko'}
        emptyTitle="Savolingizni yozing — AI yordamchi darhol javob beradi"
        typing="Merko AI yozmoqda…"
        quick={['Savolim bor', 'Xatolik topdim', 'Tarifni o‘zgartirmoqchiman', 'Yangi imkoniyat taklif qilaman']}
      />
    </div>
  );
}
