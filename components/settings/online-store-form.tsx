'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, MapPin, Phone } from 'lucide-react';
import { updateCompanySettingsAction } from '@/lib/actions/admin';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';

const input =
  'h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30';

/** Onlayn do'kon: Merko katalogida ko'rinish, ish vaqti va xarita. */
export function OnlineStoreForm({
  initial,
}: {
  initial: { catalogPublic: boolean; hours: string; mapUrl: string; address: string | null; phone: string | null; productCount: number };
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showToast } = useToast();
  const [visible, setVisible] = useState(initial.catalogPublic);
  const [hours, setHours] = useState(initial.hours);
  const [mapUrl, setMapUrl] = useState(initial.mapUrl);
  const [saving, setSaving] = useState(false);

  async function save(next?: { visible?: boolean }) {
    setSaving(true);
    try {
      await updateCompanySettingsAction({
        catalogPublic: next?.visible ?? visible,
        workingHours: hours.trim(),
        mapUrl: mapUrl.trim(),
      });
      showToast(t('saved'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="overflow-hidden rounded-[28px] bg-surface">
        <div className="flex items-center justify-between gap-4 p-5">
          <span>
            <span className="block text-[18px] font-bold text-ink">{t('co_catalog_show')}</span>
            <span className="mt-1 block text-[13px] leading-snug text-warm-gray">{t('co_catalog_hint')}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={visible}
            disabled={saving}
            onClick={() => {
              const v = !visible;
              setVisible(v);
              void save({ visible: v });
            }}
            className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${visible ? 'bg-rose' : 'bg-ink/15'}`}
          >
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${visible ? 'left-7' : 'left-1'}`} />
          </button>
        </div>
        <div className={`border-t border-ink/[0.06] px-5 py-3 text-[14px] ${visible ? 'text-sage' : 'text-warm-gray'}`}>
          {visible ? t('os_visible').replace('{n}', initial.productCount.toLocaleString('ru-RU')) : t('os_hidden')}
        </div>
      </section>

      <section className="overflow-hidden rounded-[28px] bg-surface">
        <h2 className="border-b border-ink/[0.06] px-5 py-4 text-[20px] font-bold text-ink">{t('os_info')}</h2>
        <div className="space-y-3 p-4">
          <Link href="/settings/company" className="flex items-center gap-3 rounded-2xl bg-ink/[0.04] px-4 py-3">
            <span className="min-w-0 flex-1 space-y-1">
              <span className="flex items-center gap-2 text-[15px] text-ink">
                <MapPin size={16} className="shrink-0 text-rose" />
                <span className="truncate">{initial.address || t('os_no_address')}</span>
              </span>
              <span className="flex items-center gap-2 font-data text-[15px] text-ink">
                <Phone size={16} className="shrink-0 text-rose" />
                <span className="truncate">{initial.phone || t('os_no_phone')}</span>
              </span>
            </span>
            <span className="shrink-0 text-[13px] font-semibold text-rose">{t('pd_edit')}</span>
            <ChevronRight size={18} className="shrink-0 text-warm-gray" />
          </Link>
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('co_hours')}</span>
            <input value={hours} onChange={(e) => setHours(e.target.value)} placeholder={t('co_hours_ph')} className={input} />
          </label>
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('co_map')}</span>
            <input value={mapUrl} onChange={(e) => setMapUrl(e.target.value)} placeholder="https://maps.app.goo.gl/..." className={input} />
            <span className="mt-1 block px-1 text-[12px] text-warm-gray">{t('co_map_hint')}</span>
          </label>
          <button type="button" onClick={() => save()} disabled={saving} className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-60">
            {saving ? t('saving') : t('save')}
          </button>
        </div>
      </section>
    </>
  );
}
