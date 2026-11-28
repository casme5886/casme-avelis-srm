'use client';

import Link from 'next/link';
import { ChevronLeft, PlayCircle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';

/**
 * O'quv videolar sahifasi. Videolar tayyor bo'lgach, VIDEOS ro'yxatiga qo'shiladi:
 * { title: 'Kassada sotuv qilish', youtubeId: 'xxxxxxxxxxx', duration: '3:20' }
 */
const VIDEOS: { title: string; youtubeId: string; duration?: string }[] = [];

export function LearnPageView() {
  const { t } = useTranslation();
  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-8 animate-fade-in sm:mx-auto sm:mt-0 sm:max-w-2xl">
      <div className="flex items-center rounded-b-3xl bg-surface px-2 py-3 shadow-sm sm:rounded-3xl">
        <Link href="/dashboard" aria-label="Orqaga" className="flex h-11 w-11 items-center justify-center text-rose">
          <ChevronLeft size={28} />
        </Link>
        <p className="flex-1 pr-11 text-center text-[17px] font-semibold text-ink">{t('learn_title')}</p>
      </div>

      {VIDEOS.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl bg-surface px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rose/[0.1] text-rose">
            <PlayCircle size={32} />
          </span>
          <p className="mt-4 text-[17px] font-semibold text-ink">{t('learn_soon')}</p>
          <p className="mt-1 text-[15px] text-warm-gray">{t('learn_subtitle')}</p>
        </div>
      ) : (
        VIDEOS.map((v) => (
          <section key={v.youtubeId} className="overflow-hidden rounded-3xl bg-surface">
            <div className="aspect-video w-full bg-black">
              <iframe
                className="h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}`}
                title={v.title}
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
            <div className="flex items-center justify-between px-5 py-4">
              <p className="text-[16px] font-semibold text-ink">{v.title}</p>
              {v.duration && <span className="text-sm text-warm-gray">{v.duration}</span>}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
