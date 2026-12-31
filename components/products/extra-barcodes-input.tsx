'use client';

import { useState } from 'react';
import { Barcode as BarcodeIcon, Plus, X } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { BarcodeScannerModal } from './barcode-scanner-modal';

/**
 * Qo'shimcha shtrix-kodlar: bitta mahsulotda bir nechta kod (masalan, turli partiya/qadoq).
 * Kassada va kirimda istalgan kod bilan topiladi.
 */
export function ExtraBarcodesInput({
  value,
  onChange,
  main,
  disabled,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  main?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [scan, setScan] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function add(raw: string) {
    const c = raw.trim();
    setErr(null);
    if (!c) return;
    if (c === (main ?? '').trim() || value.includes(c)) return setErr(t('xb_dup'));
    if (value.length >= 20) return;
    onChange([...value, c]);
    setDraft('');
  }

  return (
    <div>
      <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('xb_title')}</label>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((c) => (
            <span key={c} className="inline-flex items-center gap-1 rounded-full bg-ink/[0.06] py-1 pl-3 pr-1 font-data text-[13px] text-ink">
              {c}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onChange(value.filter((x) => x !== c))}
                  aria-label={`${t('delete_button')}: ${c}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-warm-gray hover:bg-ink/10 hover:text-danger"
                >
                  <X size={13} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {!disabled && (
        <div className="flex gap-1.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add(draft);
              }
            }}
            placeholder={t('xb_placeholder')}
            className="w-full rounded-lg border border-ink/10 bg-surface px-3.5 py-2.5 font-data text-[14px] outline-none focus:border-rose"
          />
          <button
            type="button"
            onClick={() => setScan(true)}
            aria-label={t('pos_scan_button')}
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-ink/10 bg-surface text-ink hover:border-rose hover:text-rose"
          >
            <BarcodeIcon size={16} />
          </button>
          <button
            type="button"
            onClick={() => add(draft)}
            disabled={!draft.trim()}
            aria-label={t('add_new')}
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg bg-rose text-white disabled:opacity-40"
          >
            <Plus size={18} />
          </button>
        </div>
      )}
      {err ? <p className="mt-1 text-xs text-red-700">{err}</p> : <p className="mt-1 text-xs text-warm-gray">{t('xb_hint')}</p>}
      <BarcodeScannerModal
        open={scan}
        onClose={() => setScan(false)}
        onDetected={(code) => {
          setScan(false);
          add(code);
        }}
      />
    </div>
  );
}
