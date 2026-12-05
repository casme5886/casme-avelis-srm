'use client';

import { useEffect, useState } from 'react';
import { Info, CheckCircle2, AlertTriangle, X, CalendarClock, Wrench } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';

export type Announcement = {
  id: string;
  title: string;
  body: string | null;
  level: 'info' | 'success' | 'warning';
  link_url: string | null;
  link_text: string | null;
  kind?: string | null;
  starts_at?: string | null;
  until_at?: string | null;
};

const MONTHS: Record<string, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
/** Toshkent vaqti bo'yicha: "5-dekabr, 02:00" (bir kunda bo'lsa ikkinchisi faqat soat) */
function tkt(iso: string, lang: string, withDate = true) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3);
  const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  if (!withDate) return hm;
  const m = (MONTHS[lang] ?? MONTHS.uz)[d.getUTCMonth()];
  const day = lang === 'uz' ? `${d.getUTCDate()}-${m}` : `${d.getUTCDate()} ${m}`;
  return `${day}, ${hm}`;
}
const sameDay = (a: string, b: string) =>
  new Date(new Date(a).getTime() + 5 * 3600e3).toISOString().slice(0, 10) === new Date(new Date(b).getTime() + 5 * 3600e3).toISOString().slice(0, 10);

const LEVEL = {
  info: { icon: Info, cls: 'bg-rose/[0.08] text-rose' },
  success: { icon: CheckCircle2, cls: 'bg-sage/[0.12] text-sage' },
  warning: { icon: AlertTriangle, cls: 'bg-amber/[0.14] text-amber' },
} as const;

const KEY = 'merko-dismissed-announcements';

/** Panel tepasidagi xabarlar: obuna muddati (adminga) va Merko e'lonlari. */
export function NoticeBar({
  subscription,
  announcements,
  supportPhone,
}: {
  subscription: { daysLeft: number; trial: boolean; expires: string } | null;
  announcements: Announcement[];
  supportPhone: string;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const { t, language } = useTranslation();
  useEffect(() => {
    try {
      setHidden(JSON.parse(localStorage.getItem(KEY) || '[]'));
    } catch {
      /* brauzer xotirasi yo'q */
    }
  }, []);

  function dismiss(id: string) {
    const next = [...hidden, id];
    setHidden(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next.slice(-50)));
    } catch {
      /* e'tiborsiz */
    }
  }

  const list = announcements.filter((a) => !hidden.includes(a.id));
  if (!subscription && list.length === 0) return null;

  return (
    <div className="mb-4 space-y-2">
      {subscription && (
        <div className="flex items-center gap-3 rounded-2xl bg-amber/[0.14] px-4 py-3">
          <CalendarClock size={22} className="shrink-0 text-amber" />
          <p className="min-w-0 flex-1 text-[15px] text-ink">
            <b className="font-semibold">
              {subscription.trial ? t('notice_trial') : t('notice_subscription')}{' '}
              {subscription.daysLeft <= 0 ? t('notice_ends_today') : t('notice_days_left').replace('{n}', String(subscription.daysLeft))}
            </b>{' '}
            <span className="text-ink/65">({subscription.expires.split('-').reverse().join('.')}). {t('notice_pay')}</span>
          </p>
          <a href={`tel:${supportPhone.replace(/[^\d+]/g, '')}`} className="shrink-0 rounded-full bg-amber px-3.5 py-1.5 text-[14px] font-semibold text-white">
            {t('notice_contact')}
          </a>
        </div>
      )}
      {list.map((a) => {
        if (a.kind === 'maintenance' && a.starts_at && a.until_at) {
          const now = Date.now();
          const running = now >= new Date(a.starts_at).getTime();
          const from = tkt(a.starts_at, language);
          const to = tkt(a.until_at, language, !sameDay(a.starts_at, a.until_at) || running);
          const msg = (running ? t('notice_mt_now') : t('notice_mt_soon')).replace('{from}', from).replace('{to}', to);
          return (
            <div key={a.id} className="flex items-start gap-3 rounded-2xl bg-amber/[0.14] px-4 py-3">
              <Wrench size={22} className="mt-0.5 shrink-0 text-amber" />
              <div className="min-w-0 flex-1 text-ink">
                <p className="text-[15px] font-semibold">{a.title && a.title !== 'Texnik ishlar' ? a.title : t('notice_mt_title')}</p>
                <p className="mt-0.5 text-[14px] text-ink/80">{msg}</p>
                {a.body && <p className="mt-0.5 whitespace-pre-line text-[14px] text-ink/65">{a.body}</p>}
              </div>
              <button type="button" onClick={() => dismiss(a.id)} aria-label={t('close')} className="shrink-0 rounded-full p-1 text-ink/40 hover:text-ink">
                <X size={18} />
              </button>
            </div>
          );
        }
        const L = LEVEL[a.level] ?? LEVEL.info;
        const Icon = L.icon;
        return (
          <div key={a.id} className={`flex items-start gap-3 rounded-2xl px-4 py-3 ${L.cls}`}>
            <Icon size={22} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 text-ink">
              <p className="text-[15px] font-semibold">{a.title}</p>
              {a.body && <p className="mt-0.5 whitespace-pre-line text-[14px] text-ink/70">{a.body}</p>}
              {a.link_url && (
                <a href={a.link_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[14px] font-semibold text-rose underline">
                  {a.link_text || t('notice_more')}
                </a>
              )}
            </div>
            <button type="button" onClick={() => dismiss(a.id)} aria-label={t('close')} className="shrink-0 rounded-full p-1 text-ink/40 hover:text-ink">
              <X size={18} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
