'use client';

import { SubpageHeader } from '@/components/settings/ios-list';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';

/** Sozlamalarning ichki sahifasi: iOS sarlavha + oq karta ichida panel. */
export function SettingsSectionPage({ titleKey, children, backHref = '/settings' }: { titleKey: TranslationKey; children: React.ReactNode; backHref?: string }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-8 animate-fade-in">
      <SubpageHeader title={t(titleKey)} backHref={backHref} />
      {children}
    </div>
  );
}

export function SectionCard({ children }: { children: React.ReactNode }) {
  return <section className="rounded-3xl bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">{children}</section>;
}
