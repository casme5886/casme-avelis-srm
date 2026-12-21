'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronUp, Sparkles } from 'lucide-react';
import { ChatWindow } from '@/components/support/chat-window';
import { useSupportChat } from '@/components/support/tenant-chat';

/**
 * AI chat — tepadan pastga tushadigan panel. Sahifadan chiqilmaydi: yopilganda panel yana tepaga
 * ko'tarilib yo'qoladi va foydalanuvchi o'sha sahifada qoladi. AI qaysi sahifadan ochilganini biladi.
 */
export function AiChatSheet({ page, title, onClose }: { page: string; title?: string; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  const { load, send, upload, rate } = useSupportChat(page);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(r);
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close() {
    setShown(false);
    setTimeout(onClose, 320);
  }

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Merko AI yordamchi">
      <button
        type="button"
        aria-label="Yopish"
        onClick={close}
        className={`absolute inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity duration-300 ${shown ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        className={`absolute inset-x-0 top-0 mx-auto flex h-[min(88dvh,760px)] max-w-2xl flex-col overflow-hidden rounded-b-[28px] bg-surface shadow-[0_24px_60px_rgba(0,0,0,0.25)] transition-transform duration-300 ease-[cubic-bezier(.2,.9,.3,1)] sm:top-3 sm:rounded-[28px] ${shown ? 'translate-y-0' : '-translate-y-[105%]'}`}
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex items-center gap-3 border-b border-ink/[0.06] px-4 py-3">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose to-violet-500 text-white shadow-[0_6px_16px_rgba(71,69,219,0.35)]">
            <Sparkles size={20} />
            <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-sage" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16.5px] font-semibold text-ink">Merko AI</span>
            <span className="block truncate text-[12.5px] text-warm-gray">{title ? `«${title}» bo‘limi bo‘yicha so‘rang` : 'Darhol javob beradi · kerak bo‘lsa operator qo‘shiladi'}</span>
          </span>
        </div>
        <ChatWindow
          className="min-h-0 flex-1"
          load={load}
          send={send}
          mine={(m) => !m.from_merko}
          otherName={() => 'Merko'}
          emptyTitle={title ? `«${title}» bo‘yicha nima qilmoqchisiz?` : 'Savolingizni yozing'}
          typing="Merko AI yozmoqda…"
          upload={upload}
          rate={rate}
          voice
          quick={title ? [`${title} bo‘limida nima qilsa bo‘ladi?`, 'Qanday ishlatiladi?', 'Xatolik chiqyapti'] : ['Savolim bor', 'Xatolik topdim']}
        />
        {/* Pastdagi tutqich: bosish yoki yuqoriga surish — panel yopiladi */}
        <button
          type="button"
          onClick={close}
          onTouchStart={(e) => (startY.current = e.touches[0].clientY)}
          onTouchEnd={(e) => {
            if (startY.current !== null && e.changedTouches[0].clientY - startY.current < -30) close();
            startY.current = null;
          }}
          aria-label="Yopish"
          className="flex h-9 shrink-0 items-center justify-center gap-1 border-t border-ink/[0.06] text-[12.5px] font-medium text-warm-gray"
        >
          <ChevronUp size={16} /> Yopish
        </button>
      </div>
    </div>,
    document.body,
  );
}
