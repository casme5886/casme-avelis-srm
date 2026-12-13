'use client';

import Link from 'next/link';
import { ChevronRight, Phone, Send, PlayCircle, MessageSquare, Sparkles } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { SubpageHeader } from '@/components/settings/ios-list';

export function HelpView({
  supportPhone,
  supportTelegram,
  videos: LEARN_VIDEOS = [],
  aiEnabled = false,
}: {
  supportPhone: string;
  supportTelegram: string;
  videos?: { title: string; youtubeId: string; duration?: string }[];
  aiEnabled?: boolean;
}) {
  const { t } = useTranslation();
  const tgHref = supportTelegram
    ? supportTelegram.startsWith('http')
      ? supportTelegram
      : `https://t.me/${supportTelegram.replace(/^@/, '')}`
    : null;

  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-8 animate-fade-in">
      <SubpageHeader title={t('help_title')} />

      <section className="overflow-hidden rounded-3xl bg-surface">
        <Link href="/learn" className="flex items-center justify-between border-b border-ink/[0.06] px-5 py-5">
          <span className="text-[19px] font-bold text-ink">{t('help_learn_srm')}</span>
          <ChevronRight size={22} className="text-rose" />
        </Link>
        <div className="flex gap-3 overflow-x-auto px-4 py-4 [scrollbar-width:none]">
          {LEARN_VIDEOS.length === 0 ? (
            <div className="flex h-56 w-40 shrink-0 flex-col items-center justify-center rounded-[22px] bg-rose/[0.08] px-3 text-center">
              <PlayCircle size={36} className="text-rose" />
              <p className="mt-2 text-[14px] font-medium text-ink/70">{t('learn_soon')}</p>
            </div>
          ) : (
            LEARN_VIDEOS.map((v) => (
              <Link
                key={v.youtubeId}
                href="/learn"
                className="relative h-56 w-40 shrink-0 overflow-hidden rounded-[22px] bg-black"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`}
                  alt=""
                  className="h-full w-full object-cover opacity-90"
                />
                <span className="absolute inset-x-2 top-2 rounded-xl bg-white/95 px-2 py-1.5 text-center text-[13px] font-semibold leading-tight text-black">
                  {v.title}
                </span>
                <PlayCircle size={22} className="absolute bottom-3 left-3 text-white" />
              </Link>
            ))
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl bg-surface">
        <p className="border-b border-ink/[0.06] px-5 py-5 text-[19px] font-bold text-ink">{t('acc_need_help')}</p>
        {aiEnabled && (
          <Link href="/help/ai" className="mx-4 mt-4 flex items-center gap-3 rounded-[22px] bg-rose p-4 text-white">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
              <Sparkles size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold">AI yordamchi</span>
              <span className="block text-[13px] text-white/80">Merko bo‘yicha savolga darhol javob — kechasi ham</span>
            </span>
            <ChevronRight size={20} />
          </Link>
        )}
        <Link href="/help/support" className="mx-4 mt-4 flex items-center gap-3 rounded-[22px] bg-rose/[0.08] p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose text-white">
            <MessageSquare size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold text-ink">Merko bilan chat</span>
            <span className="block text-[13px] text-warm-gray">Savol yoki muammo bo‘lsa yozing — Merko jamoasi shu yerda javob beradi</span>
          </span>
          <ChevronRight size={20} className="text-rose" />
        </Link>
        <div className="grid grid-cols-2 gap-3 p-4">
          <a href={`tel:${supportPhone.replace(/\s/g, '')}`} className="flex h-40 flex-col justify-between rounded-[22px] bg-ink/[0.05] p-5">
            <Phone size={26} className="text-rose" fill="currentColor" />
            <span className="text-[16px] font-medium leading-snug text-ink/80">{t('help_call')}</span>
          </a>
          {tgHref ? (
            <a href={tgHref} target="_blank" rel="noreferrer" className="flex h-40 flex-col justify-between rounded-[22px] bg-ink/[0.05] p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose text-white">
                <Send size={16} className="-ml-0.5" />
              </span>
              <span className="text-[16px] font-medium leading-snug text-ink/80">{t('help_telegram')}</span>
            </a>
          ) : (
            <div className="flex h-40 flex-col justify-between rounded-[22px] bg-ink/[0.03] p-5 opacity-60">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink/30 text-white">
                <Send size={16} className="-ml-0.5" />
              </span>
              <span className="text-[16px] font-medium leading-snug text-ink/60">{t('help_telegram')}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
