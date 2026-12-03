'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from '@/lib/i18n/language-context';
import { settingsGroups, type SettingsFlags } from './settings-items';

/** Kompyuterda sozlamalar sahifalarining chap tomonidagi doimiy menyu. */
export function SettingsDesktopNav(flags: SettingsFlags) {
  const { t } = useTranslation();
  const path = usePathname() ?? '';
  const groups = settingsGroups(t as (k: string) => string, flags);
  return (
    <nav className="space-y-3">
      <Link href="/settings" className="block px-3 pb-1 text-[22px] font-bold text-ink">
        {t('nav_settings')}
      </Link>
      {groups.map((g) => (
        <div key={g.key} className="overflow-hidden rounded-2xl bg-surface p-1.5">
          {g.items.map((it) => {
            const active = path === it.href || path.startsWith(it.href + '/');
            const Icon = it.icon;
            return (
              <Link
                key={it.href}
                href={it.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
                  active ? 'bg-rose text-white' : 'text-ink/80 hover:bg-ink/[0.04]'
                }`}
              >
                <Icon size={19} className={active ? 'text-white' : 'text-rose'} fill={it.fill ? 'currentColor' : 'none'} />
                <span className="truncate font-medium">{it.title}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
