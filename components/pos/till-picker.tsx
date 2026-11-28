'use client';

import { useRouter } from 'next/navigation';
import { Monitor } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { SettingsGroup, SettingsRow } from '@/components/settings/ios-list';

export const POS_TILL_COOKIE = 'pos_till';

/**
 * Kassa biriktirilmagan admin/menejer uchun: qaysi kassada sotuv qilishni tanlash.
 * Tanlov shu qurilmada eslab qolinadi (cookie), keyingi safar to'g'ridan-to'g'ri ochiladi.
 */
export function TillPicker({ tills }: { tills: { id: string; name: string; branch: string | null }[] }) {
  const { t } = useTranslation();
  const router = useRouter();

  function choose(id: string) {
    document.cookie = `${POS_TILL_COOKIE}=${id}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-xl space-y-3 animate-fade-in">
      <div className="px-1 pt-2">
        <h1 className="font-display text-2xl text-ink">{t('pos_pick_till')}</h1>
        <p className="mt-1 text-[15px] text-warm-gray">{t('pos_pick_till_desc')}</p>
      </div>
      {tills.length === 0 ? (
        <SettingsGroup>
          <SettingsRow title={t('pos_no_tills')} subtitle={t('pos_no_tills_desc')} href="/settings/branches" />
        </SettingsGroup>
      ) : (
        <SettingsGroup>
          {tills.map((tl) => (
            <SettingsRow
              key={tl.id}
              onClick={() => choose(tl.id)}
              icon={<Monitor size={22} />}
              title={tl.name}
              subtitle={tl.branch ?? undefined}
            />
          ))}
        </SettingsGroup>
      )}
    </div>
  );
}
