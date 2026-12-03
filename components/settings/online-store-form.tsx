'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { ChevronRight, LocateFixed, MapPin, Phone } from 'lucide-react';
import { coordsFromMapUrl } from '@/lib/store-page/platforms';
import { defaultSchedule, parseSchedule, scheduleSummary, type WeekSchedule } from '@/lib/store-page/schedule';
import { ScheduleEditor } from '@/components/settings/schedule-editor';

const LocationPicker = dynamic(() => import('@/components/maps/leaflet-map').then((m) => m.LocationPicker), { ssr: false });
import { updateCompanySettingsAction } from '@/lib/actions/admin';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';

const input =
  'h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30';

/** Onlayn do'kon: Merko katalogida ko'rinish, ish vaqti va xarita. */
export function OnlineStoreForm({
  initial,
}: {
  initial: { catalogPublic: boolean; hours: string; mapUrl: string; address: string | null; phone: string | null; productCount: number; lat: number | null; lng: number | null; schedule: unknown };
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showToast } = useToast();
  const [visible, setVisible] = useState(initial.catalogPublic);
  const [mapUrl, setMapUrl] = useState(initial.mapUrl);
  const [saving, setSaving] = useState(false);
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(
    initial.lat != null && initial.lng != null ? { lat: initial.lat, lng: initial.lng } : coordsFromMapUrl(initial.mapUrl)
  );
  const [locating, setLocating] = useState(false);
  const initialSchedule = parseSchedule(initial.schedule);
  const [schedule, setSchedule] = useState<WeekSchedule>(initialSchedule ?? defaultSchedule());
  const [sameEveryDay, setSameEveryDay] = useState(
    !initialSchedule || initialSchedule.every((d) => JSON.stringify(d) === JSON.stringify(initialSchedule[0]))
  );

  async function save(next?: { visible?: boolean }) {
    setSaving(true);
    try {
      await updateCompanySettingsAction({
        catalogPublic: next?.visible ?? visible,
        workingHours: scheduleSummary(schedule),
        workingSchedule: schedule,
        mapUrl: mapUrl.trim(),
        geoLat: geo?.lat ?? null,
        geoLng: geo?.lng ?? null,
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
            <span className="block text-[20px] font-bold text-ink">{t('os_switch')}</span>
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
          <div>
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('co_hours')}</span>
            <ScheduleEditor
              value={schedule}
              onChange={setSchedule}
              same={sameEveryDay}
              onSameChange={setSameEveryDay}
              labels={{ same: t('os_same_every_day'), dayOff: t('os_day_off'), allDay: t('os_all_day'), everyDay: t('os_every_day') }}
            />
            <span className="mt-1.5 block px-1 text-[13px] text-sage">{scheduleSummary(schedule)}</span>
          </div>
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('co_map')}</span>
            <input value={mapUrl} onChange={(e) => setMapUrl(e.target.value)} placeholder="https://maps.app.goo.gl/..." className={input} />
            <span className="mt-1 block px-1 text-[12px] text-warm-gray">{t('co_map_hint')}</span>
          </label>
          <div>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-[14px] font-medium text-warm-gray">{t('os_pin')}</span>
              <button
                type="button"
                disabled={locating}
                onClick={() => {
                  if (!navigator.geolocation) return;
                  setLocating(true);
                  navigator.geolocation.getCurrentPosition(
                    (p) => {
                      setGeo({ lat: p.coords.latitude, lng: p.coords.longitude });
                      setLocating(false);
                    },
                    () => {
                      setLocating(false);
                      showToast(t('os_geo_denied'), 'error');
                    },
                    { enableHighAccuracy: true, timeout: 10000 }
                  );
                }}
                className="flex items-center gap-1.5 text-[14px] font-semibold text-rose disabled:opacity-50"
              >
                <LocateFixed size={16} /> {t('os_my_location')}
              </button>
            </div>
            <LocationPicker value={geo} onChange={setGeo} className="h-64 w-full" />
            <span className="mt-1 block px-1 text-[12px] text-warm-gray">{geo ? t('os_pin_set') : t('os_pin_hint')}</span>
          </div>
          <button type="button" onClick={() => save()} disabled={saving} className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-60">
            {saving ? t('saving') : t('save')}
          </button>
        </div>
      </section>
    </>
  );
}
