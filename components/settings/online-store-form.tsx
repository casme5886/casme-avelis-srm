'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { STORE_CATEGORIES } from '@/lib/store-page/categories';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import { ChevronRight, LocateFixed, MapPin, Package, Search } from 'lucide-react';
import { coordsFromMapUrl } from '@/lib/store-page/platforms';
import { defaultSchedule, parseSchedule, scheduleSummary, type WeekSchedule } from '@/lib/store-page/schedule';
import { ScheduleEditor } from '@/components/settings/schedule-editor';

const LocationPicker = dynamic(() => import('@/components/maps/leaflet-map').then((m) => m.LocationPicker), { ssr: false });
import { updateCompanySettingsAction } from '@/lib/actions/admin';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatPhoneInput } from '@/lib/phone';

const input =
  'h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30';

/** Onlayn do'kon: Merko katalogida ko'rinish, ish vaqti va xarita. */
export function OnlineStoreForm({
  initial,
}: {
  initial: { catalogPublic: boolean; hours: string; mapUrl: string; address: string | null; phone: string | null; productCount: number; lat: number | null; lng: number | null; schedule: unknown; name: string | null; category?: string | null };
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
  const [address, setAddress] = useState(initial.address ?? '');
  const [name, setName] = useState(initial.name ?? '');
  const [category, setCategory] = useState<string | null>(initial.category ?? null);
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [picking, setPicking] = useState(false);
  const [searchQ, setSearchQ] = useState(initial.address ?? '');
  const [pinLabel, setPinLabel] = useState('');
  const revReq = useRef(0);
  const geoBefore = useRef<{ lat: number; lng: number } | null>(null);

  // Belgi turgan joyning manzili (OpenStreetMap, kalitsiz).
  async function reverse(v: { lat: number; lng: number }) {
    const id = ++revReq.current;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&lat=${v.lat}&lon=${v.lng}`, {
        headers: { 'Accept-Language': 'uz,ru' },
      });
      const j = (await r.json()) as { address?: Record<string, string>; display_name?: string };
      if (id !== revReq.current) return;
      const a = j.address ?? {};
      const parts = [a.city || a.town || a.village || a.state, a.suburb || a.neighbourhood, [a.road, a.house_number].filter(Boolean).join(' ')].filter(Boolean);
      setPinLabel(parts.join(', ') || j.display_name || '');
    } catch {
      /* manzil topilmasa ham joy saqlanadi */
    }
  }

  function locateMe() {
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
  }

  // Manzilni xaritadan topish (OpenStreetMap Nominatim — kalitsiz).
  async function findAddress(text: string) {
    const v = text.trim();
    if (!v) return;
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=uz,kz,kg,tj,tm,ru&q=${encodeURIComponent(v)}`,
        { headers: { 'Accept-Language': 'uz,ru' } }
      );
      const j = (await r.json()) as { lat: string; lon: string }[];
      if (j[0]) setGeo({ lat: Number(j[0].lat), lng: Number(j[0].lon) });
      else showToast(t('os_not_found'), 'error');
    } catch {
      showToast(t('os_not_found'), 'error');
    }
  }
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
        companyName: name.trim() || undefined,
        companyPhone: phone.trim(),
        companyAddress: address.trim(),
        workingHours: scheduleSummary(schedule),
        workingSchedule: schedule,
        mapUrl: mapUrl.trim(),
        geoLat: geo?.lat ?? null,
        geoLng: geo?.lng ?? null,
        storeCategory: category,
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
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('company_name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={input} />
          </label>
          <div>
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('os_category')}</span>
            <div className="flex flex-wrap gap-2">
              {STORE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory((cur) => (cur === c.id ? null : c.id))}
                  className={`flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[14px] transition-colors ${
                    category === c.id ? 'border-rose bg-rose/[0.08] font-semibold text-rose' : 'border-ink/10 text-ink/75'
                  }`}
                >
                  <span>{c.emoji}</span> {c.uz}
                </button>
              ))}
            </div>
            <span className="mt-1.5 block px-1 text-[13px] text-warm-gray">{t('os_category_hint')}</span>
          </div>
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('os_address')}</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('co_address_ph')} className={input} />
          </label>
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t('phone')}</span>
            <input type="tel" inputMode="tel" value={formatPhoneInput(phone)} onChange={(e) => setPhone(formatPhoneInput(e.target.value))} placeholder="+998 90 123 45 67" className={`${input} font-data`} />
          </label>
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

          <button
            type="button"
            onClick={() => {
              geoBefore.current = geo;
              setPicking(true);
            }}
            className={`flex h-14 w-full items-center gap-3 rounded-2xl px-4 text-left ${geo ? 'bg-sage/[0.08]' : 'bg-rose/[0.06]'}`}
          >
            <MapPin size={20} className={geo ? 'text-sage' : 'text-rose'} />
            <span className="min-w-0 flex-1">
              <span className={`block text-[16px] font-semibold ${geo ? 'text-sage' : 'text-rose'}`}>{geo ? t('os_pin_done') : t('os_pin_btn')}</span>
              {geo && <span className="block truncate font-data text-[12px] text-warm-gray">{geo.lat.toFixed(5)}, {geo.lng.toFixed(5)}</span>}
            </span>
            <ChevronRight size={18} className="text-warm-gray" />
          </button>
          <button type="button" onClick={() => save()} disabled={saving} className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-60">
            {saving ? t('saving') : t('save')}
          </button>
        </div>
      </section>

      <Link href="/settings/online-store/products" className="flex items-center gap-3 rounded-[28px] bg-surface px-5 py-5">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose/[0.08] text-rose">
          <Package size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold text-ink">{t('op_title')}</span>
          <span className="block text-[13px] text-warm-gray">{t('op_btn_sub')}</span>
        </span>
        <ChevronRight size={20} className="text-warm-gray" />
      </Link>

      {picking &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex flex-col bg-surface">
            <div className="flex items-center justify-between px-5 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}>
              <button
                type="button"
                onClick={() => {
                  setGeo(geoBefore.current);
                  setPicking(false);
                }}
                className="text-[17px] text-ink/70"
              >
                {t('cancel')}
              </button>
              <p className="text-[18px] font-semibold text-ink">{t('os_pin')}</p>
              <span className="w-[60px]" />
            </div>
            <div className="flex gap-2 px-4 pb-3">
              <form
                className="relative flex-1"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await findAddress(searchQ);
                }}
              >
                <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder={t('os_find_address')}
                  className="h-12 w-full rounded-2xl bg-ink/[0.05] pl-11 pr-4 text-[16px] text-ink outline-none"
                />
              </form>
              <button
                type="button"
                disabled={locating}
                onClick={locateMe}
                aria-label={t('os_my_location')}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose text-white disabled:opacity-50"
              >
                <LocateFixed size={20} />
              </button>
            </div>
            <div className="relative flex-1 px-4">
              <LocationPicker value={geo} onChange={(v) => { setGeo(v); void reverse(v); }} className="h-full w-full" />
            </div>
            <div className="space-y-2 px-4 pt-3" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}>
              <div className="flex items-center gap-3 rounded-2xl bg-ink/[0.04] px-4 py-3">
                <MapPin size={18} className="shrink-0 text-rose" />
                <span className="min-w-0 flex-1 text-[15px] leading-snug text-ink">{pinLabel || t('os_pin_move_hint')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (pinLabel && !address.trim()) setAddress(pinLabel);
                  setPicking(false);
                }}
                disabled={!geo}
                className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-50"
              >
                {t('os_pick_here')}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
