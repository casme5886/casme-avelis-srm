'use client';

import { useEffect, useRef, useState } from 'react';
import { EyeOff, ImageOff, ScanBarcode, Search, X } from 'lucide-react';
import { BarcodeScannerModal } from '@/components/products/barcode-scanner-modal';
import { listOnlineProductsAction, setProductsOnlineHiddenAction } from '@/lib/actions/admin';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';

type Row = { id: string; image: string | null; sku: string; barcode: string | null; name: string; price: number; hidden: boolean };

/** Onlayn do'konda qaysi mahsulot ko'rinadi — har biri uchun tugma. */
export function OnlineProductsManager() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [q, setQ] = useState('');
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [scan, setScan] = useState(false);
  const req = useRef(0);

  async function load(reset: boolean) {
    const id = ++req.current;
    setLoading(true);
    const r = await listOnlineProductsAction({ q, onlyHidden, offset: reset ? 0 : rows.length });
    if (id !== req.current) return;
    setRows((x) => (reset ? r.rows : [...x, ...r.rows]));
    setTotal(r.total);
    setHiddenCount(r.hiddenCount);
    setLoading(false);
  }

  useEffect(() => {
    const tm = setTimeout(() => void load(true), 300);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, onlyHidden]);

  async function toggle(r: Row) {
    const next = !r.hidden;
    setRows((x) => x.map((y) => (y.id === r.id ? { ...y, hidden: next } : y)));
    setHiddenCount((c) => c + (next ? 1 : -1));
    const res = await setProductsOnlineHiddenAction([r.id], next);
    if ('error' in res) {
      showToast(res.error, 'error');
      setRows((x) => x.map((y) => (y.id === r.id ? { ...y, hidden: !next } : y)));
      setHiddenCount((c) => c + (next ? -1 : 1));
    }
  }

  return (
    <section className="overflow-hidden rounded-[28px] bg-surface">
      <div className="border-b border-ink/[0.06] px-5 py-4">
        <h2 className="text-[20px] font-bold text-ink">{t('op_title')}</h2>
        <p className="mt-1 text-[13px] leading-snug text-warm-gray">{t('op_hint')}</p>
      </div>
      <div className="space-y-3 p-4">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('op_search')}
            inputMode="search"
            className="h-12 w-full rounded-2xl bg-ink/[0.05] pl-11 pr-12 text-[16px] text-ink outline-none placeholder:text-warm-gray/70"
          />
          <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="clear" className="flex h-9 w-9 items-center justify-center rounded-full text-warm-gray active:bg-ink/[0.06]">
                <X size={18} />
              </button>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              onClick={() => setOnlyHidden(v)}
              className={`h-10 rounded-full border px-4 text-[14px] ${onlyHidden === v ? 'border-rose bg-rose/[0.08] font-semibold text-rose' : 'border-ink/10 text-ink/70'}`}
            >
              {v ? `${t('op_hidden')} · ${hiddenCount}` : t('emp_all')}
            </button>
          ))}
        </div>

        <div className="overflow-hidden rounded-2xl border border-ink/[0.08]">
          {rows.length === 0 && !loading && <p className="px-4 py-6 text-center text-[15px] text-warm-gray">{t('emp_nothing_found')}</p>}
          {rows.map((r, i) => (
            <div key={r.id} className={`flex items-center gap-3 px-3 py-3 ${i ? 'border-t border-ink/[0.06]' : ''}`}>
              {r.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={r.image}
                  alt=""
                  loading="lazy"
                  className={`h-14 w-14 shrink-0 rounded-xl border border-ink/10 object-cover ${r.hidden ? 'opacity-40 grayscale' : ''}`}
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-ink/5 text-warm-gray">
                  <ImageOff size={18} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className={`truncate text-[15px] font-medium ${r.hidden ? 'text-ink/45' : 'text-ink'}`}>{r.name}</p>
                <p className="flex items-center gap-1.5 truncate font-data text-[12px] text-warm-gray">
                  {r.hidden && <EyeOff size={12} className="text-amber" />}
                  {[r.sku, r.barcode].filter(Boolean).join(' / ')} · {r.price.toLocaleString('ru-RU')} so&apos;m
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!r.hidden}
                aria-label={t('op_show')}
                onClick={() => toggle(r)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${!r.hidden ? 'bg-rose' : 'bg-ink/15'}`}
              >
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${!r.hidden ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
            </div>
          ))}
        </div>
        {loading && <p className="text-center text-[14px] text-warm-gray">{t('loading')}</p>}
        {!loading && rows.length < total && (
          <button type="button" onClick={() => load(false)} className="h-12 w-full rounded-2xl bg-ink/[0.05] text-[15px] font-semibold text-rose">
            {t('op_more')} ({rows.length}/{total})
          </button>
        )}
      </div>
      <div aria-hidden className="h-20 md:hidden" />
      <button
        type="button"
        onClick={() => setScan(true)}
        className="fixed inset-x-0 z-30 mx-auto flex h-[60px] w-fit items-center gap-3 rounded-full bg-rose px-9 text-[19px] font-semibold text-white shadow-[0_10px_30px_rgba(71,69,219,0.35)] transition-transform active:scale-95 md:bottom-8"
        style={{ bottom: 'calc(5.75rem + max(env(safe-area-inset-bottom), 30px))' }}
      >
        <ScanBarcode size={26} strokeWidth={2.2} />
        {t('quick_search')}
      </button>

      <BarcodeScannerModal
        open={scan}
        onClose={() => setScan(false)}
        title={t('quick_search')}
        onDetected={(code) => {
          setScan(false);
          setOnlyHidden(false);
          setQ(code.trim());
        }}
      />
    </section>
  );
}
