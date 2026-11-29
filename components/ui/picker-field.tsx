'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, Search, X, Loader2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';

export type PickerOption = { id: string; name: string };

/**
 * Zamonaviy tanlash maydoni (Billz/iOS uslubi): bosilganda pastdan varaq
 * chiqadi — qidiruv, ro'yxat, belgilangan qiymat ✓ bilan. `onCreate`
 * berilsa, topilmagan nomni shu yerning o'zida qo'shish mumkin.
 * Forma uchun yashirin <input name> ham chiqaradi (FormData bilan ishlaydi).
 */
export function PickerField({
  label,
  name,
  options,
  value,
  defaultValue,
  onChange,
  onCreate,
  allowEmpty = true,
}: {
  label: string;
  name?: string;
  options: PickerOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  onCreate?: (name: string) => Promise<PickerOption>;
  allowEmpty?: boolean;
}) {
  const { t } = useTranslation();
  const [inner, setInner] = useState(defaultValue ?? '');
  const selected = value ?? inner;
  const [list, setList] = useState(options);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setList(options), [options]);
  useEffect(() => {
    if (open) {
      setQ('');
      setErr(null);
      setTimeout(() => inputRef.current?.focus(), 250);
    }
  }, [open]);

  const current = list.find((o) => o.id === selected);
  const term = q.trim().toLowerCase();
  const filtered = useMemo(() => (term ? list.filter((o) => o.name.toLowerCase().includes(term)) : list), [list, term]);
  const exact = list.some((o) => o.name.trim().toLowerCase() === term);

  function pick(id: string) {
    if (value === undefined) setInner(id);
    onChange?.(id);
    setOpen(false);
  }

  async function create() {
    if (!onCreate || !q.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const o = await onCreate(q.trim());
      setList((l) => [...l, o]);
      pick(o.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      {name && <input type="hidden" name={name} value={selected} />}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-[46px] w-full items-center justify-between gap-2 rounded-xl border border-ink/10 bg-surface px-3.5 text-left text-[15px] outline-none transition-colors hover:border-ink/20 focus-visible:border-rose focus-visible:ring-4 focus-visible:ring-rose-soft/40"
      >
        <span className={`truncate ${current ? 'text-ink' : 'text-warm-gray'}`}>{current?.name ?? t('pk_none')}</span>
        <ChevronDown size={18} className="shrink-0 text-warm-gray" />
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={label}>
            <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setOpen(false)} aria-hidden="true" />
            <div className="relative flex max-h-[82vh] w-full max-w-md flex-col rounded-t-[28px] bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl animate-[sheet-up_0.32s_cubic-bezier(0.16,1,0.3,1)] sm:animate-scale-in sm:rounded-[28px]">
              <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-ink/15 sm:hidden" />
              <div className="flex items-center justify-between px-5 pb-2 pt-3">
                <p className="text-[19px] font-bold text-ink">{label}</p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('close')}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.06] text-ink/60"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="px-4 pb-2">
                <div className="relative">
                  <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-warm-gray" />
                  <input
                    ref={inputRef}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (filtered.length === 1) pick(filtered[0].id);
                        else if (onCreate && q.trim() && !exact) void create();
                      }
                    }}
                    placeholder={onCreate ? `${t('search')} / ${t('add_new').toLowerCase()}` : t('search')}
                    className="h-11 w-full rounded-xl bg-ink/[0.06] pl-10 pr-3 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/40"
                  />
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-2">
                {onCreate && q.trim() && !exact && (
                  <button
                    type="button"
                    onClick={create}
                    disabled={busy}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[16px] font-semibold text-rose active:bg-rose/[0.06] disabled:opacity-60"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose/[0.1]">
                      {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={18} />}
                    </span>
                    {t('pk_create').replace('{q}', q.trim())}
                  </button>
                )}
                {err && <p className="px-3 pb-2 text-[14px] text-danger">{err}</p>}
                {allowEmpty && !term && (
                  <Row label={t('pk_none')} muted active={!selected} onClick={() => pick('')} />
                )}
                {filtered.map((o) => (
                  <Row key={o.id} label={o.name} active={o.id === selected} onClick={() => pick(o.id)} />
                ))}
                {filtered.length === 0 && !(onCreate && q.trim()) && <p className="px-3 py-6 text-center text-[15px] text-warm-gray">{t('pk_empty')}</p>}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

function Row({ label, active, muted, onClick }: { label: string; active: boolean; muted?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left text-[16px] active:bg-ink/[0.05] ${
        active ? 'bg-rose/[0.07] font-semibold text-rose' : muted ? 'text-warm-gray' : 'text-ink'
      }`}
    >
      <span className="truncate">{label}</span>
      {active && <Check size={18} strokeWidth={2.6} className="shrink-0" />}
    </button>
  );
}
