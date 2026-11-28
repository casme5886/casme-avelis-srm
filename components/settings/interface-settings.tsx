'use client';

import { Check } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { LANGUAGE_LABELS, type Language } from '@/lib/i18n/translations';
import { SettingsGroup, SettingsRow } from '@/components/settings/ios-list';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';
import { THEME_ICONS, THEME_OPTIONS, useThemePref } from '@/components/theme/theme-toggle';

export function InterfaceSettings() {
  const { t, language, setLanguage } = useTranslation();
  const [pref, choose] = useThemePref();
  return (
    <SettingsSectionPage titleKey="set_interface">
      <p className="px-4 pt-2 text-[13px] font-medium uppercase tracking-wide text-warm-gray">{t('set_language')}</p>
      <SettingsGroup>
        {(['uz', 'ru', 'en'] as Language[]).map((l) => (
          <SettingsRow
            key={l}
            onClick={() => setLanguage(l)}
            title={LANGUAGE_LABELS[l]}
            right={l === language ? <Check size={22} className="text-rose" /> : <span />}
          />
        ))}
      </SettingsGroup>
      <p className="px-4 pt-3 text-[13px] font-medium uppercase tracking-wide text-warm-gray">{t('theme_label')}</p>
      <SettingsGroup>
        {THEME_OPTIONS.map((p) => {
          const I = THEME_ICONS[p];
          return (
            <SettingsRow
              key={p}
              onClick={() => choose(p)}
              icon={<I size={22} />}
              title={t(`theme_${p}` as const)}
              right={p === pref ? <Check size={22} className="text-rose" /> : <span />}
            />
          );
        })}
      </SettingsGroup>
    </SettingsSectionPage>
  );
}
