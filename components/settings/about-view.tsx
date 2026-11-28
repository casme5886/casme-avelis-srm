'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { SettingsGroup, SettingsRow } from '@/components/settings/ios-list';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';

export function AboutView({ version, commit }: { version: string; commit: string }) {
  const { t } = useTranslation();
  return (
    <SettingsSectionPage titleKey="set_about">
      <div className="flex flex-col items-center py-6">
        <span className="flex h-20 w-20 items-center justify-center rounded-[22px] bg-rose text-[34px] font-bold text-white">S</span>
        <p className="mt-3 text-[22px] font-bold tracking-[0.18em] text-ink">SRM</p>
      </div>
      <SettingsGroup>
        <SettingsRow title={t('set_version')} right={<span className="text-[16px] text-warm-gray">{version}</span>} />
        {commit && <SettingsRow title={t('set_build')} right={<span className="font-mono text-[15px] text-warm-gray">{commit}</span>} />}
      </SettingsGroup>
    </SettingsSectionPage>
  );
}
