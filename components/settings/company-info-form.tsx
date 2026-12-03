'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateCompanySettingsAction } from '@/lib/actions/admin';
import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';

type Settings = {
  company_name: string | null;
  tax_percent: number;
  default_currency: string | null;
  receipt_footer_text: string | null;
  company_address: string | null;
  company_phone: string | null;
  tax_id: string | null;
  legal_entity_info: string | null;
  receipt_qr_content: string | null;
  working_hours?: string | null;
  map_url?: string | null;
  catalog_public?: boolean | null;
};

const input =
  'h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[17px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[28px] bg-surface">
      <h2 className="border-b border-ink/[0.06] px-5 py-4 text-[20px] font-bold text-ink">{title}</h2>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

function F({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{label}</span>
      {children}
      {hint && <span className="mt-1 block px-1 text-[12px] leading-snug text-warm-gray">{hint}</span>}
    </label>
  );
}

/** Kompaniya ma'lumotlari: bo'limlarga ajratilgan, chek ko'rinishi jonli ko'rsatiladi. */
export function CompanyInfoForm({ settings, mode = 'company' }: { settings: Settings; mode?: 'company' | 'receipt' }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [v, setV] = useState({
    companyName: settings.company_name ?? '',
    taxPercent: String(settings.tax_percent ?? 0),
    defaultCurrency: settings.default_currency ?? 'UZS',
    legalEntityInfo: settings.legal_entity_info ?? '',
    companyAddress: settings.company_address ?? '',
    companyPhone: settings.company_phone ?? '',
    taxId: settings.tax_id ?? '',
    receiptQrContent: settings.receipt_qr_content ?? '',
    receiptFooterText: settings.receipt_footer_text ?? '',
    workingHours: settings.working_hours ?? '',
    mapUrl: settings.map_url ?? '',
  });
  const [catalogPublic, setCatalogPublic] = useState(settings.catalog_public !== false);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function save() {
    setSaving(true);
    try {
      // Bo'sh qoldirilgan maydon tozalanadi ('' yuboriladi).
      await updateCompanySettingsAction(
        mode === 'company'
          ? {
              companyName: v.companyName.trim() || undefined,
              taxPercent: Number(v.taxPercent) || 0,
              defaultCurrency: v.defaultCurrency,
              companyAddress: v.companyAddress.trim(),
              companyPhone: v.companyPhone.trim(),
              workingHours: v.workingHours.trim(),
              mapUrl: v.mapUrl.trim(),
              catalogPublic,
            }
          : {
              taxId: v.taxId.trim(),
              legalEntityInfo: v.legalEntityInfo.trim(),
              receiptQrContent: v.receiptQrContent.trim(),
              receiptFooterText: v.receiptFooterText.trim(),
            }
      );
      showToast(t('saved'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      {mode === 'company' && (
      <>
      <Group title={t('co_main')}>
        <F label={t('company_name')}>
          <input value={v.companyName} onChange={set('companyName')} className={input} />
        </F>
        <div className="grid grid-cols-2 gap-3">
          <F label={t('default_currency')}>
            <div className="flex h-14 rounded-2xl bg-ink/[0.05] p-1">
              {['UZS', 'USD'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setV((s) => ({ ...s, defaultCurrency: c }))}
                  className={`flex-1 rounded-xl text-[16px] font-semibold transition-colors ${v.defaultCurrency === c ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </F>
          <F label={t('tax_percent')}>
            <div className="flex h-14 items-center rounded-2xl bg-ink/[0.05] pr-4 focus-within:ring-2 focus-within:ring-rose/30">
              <input inputMode="decimal" value={v.taxPercent} onChange={set('taxPercent')} className="h-full min-w-0 flex-1 bg-transparent px-4 font-data text-[17px] outline-none" />
              <span className="text-warm-gray">%</span>
            </div>
          </F>
        </div>
      </Group>

      <Group title={t('co_contacts')}>
        <F label={t('address')}>
          <input value={v.companyAddress} onChange={set('companyAddress')} placeholder={t('co_address_ph')} className={input} />
        </F>
        <F label={t('phone')}>
          <input type="tel" value={v.companyPhone} onChange={set('companyPhone')} placeholder="+998 90 123 45 67" className={`${input} font-data`} />
        </F>
        <F label={t('co_hours')}>
          <input value={v.workingHours} onChange={set('workingHours')} placeholder={t('co_hours_ph')} className={input} />
        </F>
        <F label={t('co_map')} hint={t('co_map_hint')}>
          <input value={v.mapUrl} onChange={set('mapUrl')} placeholder="https://maps.app.goo.gl/..." className={input} />
        </F>
      </Group>

      <Group title={t('co_catalog')}>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-[16px] font-medium text-ink">{t('co_catalog_show')}</span>
            <span className="block text-[13px] leading-snug text-warm-gray">{t('co_catalog_hint')}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={catalogPublic}
            onClick={() => setCatalogPublic((x) => !x)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${catalogPublic ? 'bg-rose' : 'bg-ink/15'}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${catalogPublic ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </label>
      </Group>

      </>
      )}

      {mode === 'receipt' && (
      <>
      <Group title={t('co_legal')}>
        <F label={t('legal_entity_label')} hint={t('legal_entity_hint')}>
          <input value={v.legalEntityInfo} onChange={set('legalEntityInfo')} placeholder="YaTT / MChJ" className={input} />
        </F>
        <F label={t('tax_id_label')} hint={t('tax_id_hint')}>
          <input inputMode="numeric" value={v.taxId} onChange={set('taxId')} className={`${input} font-data`} />
        </F>
      </Group>

      <Group title={t('co_receipt')}>
        <F label={t('qr_content_label')} hint={t('qr_content_hint')}>
          <input value={v.receiptQrContent} onChange={set('receiptQrContent')} placeholder="https://t.me/..." className={input} />
        </F>
        <F label={t('receipt_footer')}>
          <textarea
            value={v.receiptFooterText}
            onChange={set('receiptFooterText')}
            rows={3}
            placeholder={t('receipt_footer_placeholder')}
            className="w-full rounded-2xl bg-ink/[0.05] px-4 py-3.5 text-[17px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30"
          />
        </F>

        {/* Chek ko'rinishi (jonli) */}
        <div className="pt-1">
          <p className="mb-2 px-1 text-[14px] font-medium text-warm-gray">{t('co_receipt_preview')}</p>
          <div className="mx-auto w-full max-w-[280px] rounded-xl border border-dashed border-ink/15 bg-white px-4 py-4 font-mono text-[12px] leading-relaxed text-black shadow-sm">
            <p className="text-center text-[14px] font-bold">{v.companyName || '—'}</p>
            {v.legalEntityInfo && <p className="text-center">{v.legalEntityInfo}</p>}
            {v.companyAddress && <p className="text-center">{v.companyAddress}</p>}
            {v.companyPhone && <p className="text-center">{v.companyPhone}</p>}
            {v.taxId && <p className="text-center">STIR: {v.taxId}</p>}
            <p className="my-2 border-t border-dashed border-black/30" />
            <div className="flex justify-between">
              <span>Mahsulot × 1</span>
              <span>100 000</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>{t('total')}</span>
              <span>100 000 {v.defaultCurrency}</span>
            </div>
            <p className="my-2 border-t border-dashed border-black/30" />
            <div className="mx-auto h-14 w-14 rounded bg-[repeating-linear-gradient(45deg,#000_0_3px,#fff_3px_6px)] opacity-80" aria-hidden="true" />
            {v.receiptFooterText && <p className="mt-2 whitespace-pre-line text-center">{v.receiptFooterText}</p>}
          </div>
        </div>
      </Group>
      </>
      )}

      <div className="h-20 md:hidden" />
      <div
        className="fixed inset-x-0 z-30 px-3 md:static md:px-0"
        style={{ bottom: 'calc(5.25rem + max(env(safe-area-inset-bottom), 30px))' }}
      >
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mx-auto block h-14 w-full max-w-2xl rounded-2xl bg-rose text-[17px] font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,0.12)] disabled:opacity-60"
        >
          {saving ? t('saving') : t('save')}
        </button>
      </div>
    </div>
  );
}
