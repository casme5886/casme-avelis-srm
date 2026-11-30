'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** iOS uslubidagi sahifa sarlavhasi: chapda ‹ orqaga, o'rtada nom. */
export function SubpageHeader({ title, backHref, right }: { title: string; backHref?: string; right?: React.ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <div data-own-header className="-mx-4 -mt-4 mb-3 flex items-center rounded-b-3xl bg-surface px-2 py-3 shadow-sm sm:mx-0 sm:mt-0 sm:rounded-3xl">
      <button
        type="button"
        onClick={() => (backHref ? router.push(backHref) : router.back())}
        aria-label={t('back')}
        className="flex h-11 w-11 items-center justify-center text-rose"
      >
        <ChevronLeft size={28} />
      </button>
      <p className="flex-1 text-center text-[17px] font-semibold text-ink">{title}</p>
      <div className="flex h-11 w-11 items-center justify-center">{right}</div>
    </div>
  );
}

export function SettingsGroup({ children }: { children: React.ReactNode }) {
  return <section className="overflow-hidden rounded-3xl bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]">{children}</section>;
}

export function SettingsRow({
  href,
  onClick,
  icon,
  title,
  subtitle,
  right,
  danger,
}: {
  href?: string;
  onClick?: () => void;
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  danger?: boolean;
}) {
  const inner = (
    <>
      {icon && <span className={`flex w-7 shrink-0 justify-center ${danger ? 'text-danger' : 'text-rose'}`}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={`block text-[17px] font-semibold ${danger ? 'text-danger' : 'text-ink'}`}>{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-[14px] text-warm-gray">{subtitle}</span>}
      </span>
      {right ?? ((href || onClick) && <ChevronRight size={22} className="shrink-0 text-rose" />)}
    </>
  );
  const cls =
    'flex w-full items-center gap-4 border-t border-ink/[0.06] px-5 py-4 text-left first:border-t-0 transition-colors hover:bg-ink/[0.02]';
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}
