'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { AiChatSheet } from '@/components/support/ai-chat-sheet';
import { NAV } from '@/components/layout/nav-config';
import { useTranslation } from '@/lib/i18n/language-context';

/** Har sahifada «✨ AI» — Merko AI chat tepadan tushadi; yopilganda shu sahifada qolasiz. */
export function TopbarHelpButton() {
  const path = usePathname() || '/';
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (path.startsWith('/help') || path.startsWith('/pos')) return null;
  const item = NAV.flatMap((g) => g.items).filter((i) => path === i.href || path.startsWith(i.href + '/')).sort((a, b) => b.href.length - a.href.length)[0];
  const title = item ? t(item.labelKey as any) : undefined;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Merko AI yordamchi"
        title="Merko AI — shu bo'lim bo'yicha so'rang"
        className="flex h-10 items-center gap-1.5 rounded-full bg-gradient-to-r from-rose to-violet-500 px-3 text-[13.5px] font-semibold text-white shadow-[0_6px_16px_rgba(71,69,219,0.3)] transition active:scale-95 sm:h-9"
      >
        <Sparkles size={16} />
        AI
      </button>
      {open && <AiChatSheet page={path} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
