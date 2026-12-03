'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { SubpageHeader, SettingsGroup, SettingsRow, initialsOf } from '@/components/settings/ios-list';
import type { AccountSummary } from '@/lib/actions/account';
import Link from 'next/link';
import { settingsGroups } from './settings-items';

/** Sozlamalar (iOS / Billz uslubidagi ro'yxat). */
export function SettingsHub({
  account,
  isAdmin,
  globalAdmin,
  isSuperadmin = false,
}: {
  account: AccountSummary | null;
  isAdmin: boolean;
  globalAdmin: boolean;
  isSuperadmin?: boolean;
}) {
  const { t } = useTranslation();
  const name = account?.fullName ?? '';
  const sub = [account?.phone, account?.branchName ?? account?.companyName].filter(Boolean).join(' • ');
  const groups = settingsGroups(t as (k: string) => string, { isAdmin, globalAdmin, isSuperadmin });

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8 animate-fade-in lg:max-w-none">
      <div className="lg:hidden">
        <SubpageHeader title={t('nav_settings')} backHref="/dashboard" />
      </div>

      <SettingsGroup>
        <div className="flex items-center gap-4 px-5 py-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-rose text-[24px] font-semibold text-white">
            {initialsOf(name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[19px] font-bold text-ink">{name}</p>
            {sub && <p className="truncate text-[14px] text-warm-gray">{sub}</p>}
          </div>
        </div>
      </SettingsGroup>

      {/* Telefon: iOS uslubidagi ro'yxat */}
      <div className="space-y-4 lg:hidden">
        {groups.map((g) => (
          <SettingsGroup key={g.key}>
            {g.items.map((it) => {
              const Icon = it.icon;
              return <SettingsRow key={it.href} href={it.href} icon={<Icon size={24} fill={it.fill ? 'currentColor' : 'none'} />} title={it.title} subtitle={it.subtitle} />;
            })}
          </SettingsGroup>
        ))}
      </div>

      {/* Kompyuter: kartochkalar to'ri */}
      <div className="hidden space-y-6 lg:block">
        {groups.map((g) => (
          <div key={g.key}>
            {g.title && <p className="mb-2 px-1 text-[14px] font-semibold text-warm-gray">{g.title}</p>}
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
              {g.items.map((it) => {
                const Icon = it.icon;
                return (
                  <Link key={it.href} href={it.href} className="group flex items-start gap-3 rounded-2xl bg-surface p-4 transition-shadow hover:shadow-[0_4px_18px_rgba(15,23,42,0.08)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose/[0.08] text-rose">
                      <Icon size={20} fill={it.fill ? 'currentColor' : 'none'} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold text-ink group-hover:text-rose">{it.title}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-warm-gray">{it.subtitle}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
