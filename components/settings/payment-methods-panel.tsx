'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banknote, Building2, ChevronDown, ChevronUp, CreditCard, Pencil, Plus, Smartphone, Trash2, Wallet } from 'lucide-react';
import {
  createPaymentMethodAction,
  updatePaymentMethodAction,
  deletePaymentMethodAction,
  reorderPaymentMethodsAction,
} from '@/lib/actions/payment-methods';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

type PaymentMethod = {
  id: string;
  code: string;
  display_name: string;
  is_enabled: boolean;
};

/** "Humo Karta" → "humo_karta" — texnik kodni tizim o'zi yasaydi. */
function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[ʻʼ'`]/g, '')
    .replace(/[^a-z0-9\s]/gi, '')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

/** O'zbekistonda keng tarqalgan to'lov turlari — bir bosishda qo'shiladi */
const PRESETS: { code: string; name: string }[] = [
  { code: 'naqd', name: 'Naqd' },
  { code: 'karta', name: 'Plastik karta' },
  { code: 'uzcard', name: 'Uzcard' },
  { code: 'humo', name: 'Humo' },
  { code: 'click', name: 'Click' },
  { code: 'payme', name: 'Payme' },
  { code: 'uzum', name: 'Uzum Bank' },
  { code: 'paynet', name: 'Paynet' },
  { code: 'visa', name: 'Visa / Mastercard' },
  { code: 'otkazma', name: "Bank o'tkazmasi" },
  { code: 'usd', name: 'Dollar (USD)' },
];

function iconFor(code: string) {
  if (/naqd|cash|usd/.test(code)) return Banknote;
  if (/click|payme|paynet|uzum|apelsin|qr/.test(code)) return Smartphone;
  if (/otkazma|bank|perechis/.test(code)) return Building2;
  if (/karta|card|humo|uzcard|visa/.test(code)) return CreditCard;
  return Wallet;
}

function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${on ? 'bg-sage' : 'bg-ink/[0.16]'}`}
    >
      <span className={`block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-200 ${on ? 'translate-x-[20px]' : 'translate-x-0'}`} />
    </button>
  );
}

export function PaymentMethodsPanel({ methods: initial }: { methods: PaymentMethod[] }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [methods, setMethods] = useState(initial);
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const generatedCode = useMemo(() => (newName.trim() ? slugify(newName) || `pm_${newName.trim().length}${Math.abs([...newName].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)).toString(36)}` : ''), [newName]);
  const codes = new Set(methods.map((m) => m.code));
  const names = new Set(methods.map((m) => m.display_name.trim().toLowerCase()));
  const isDuplicate = !!newName.trim() && (codes.has(generatedCode) || names.has(newName.trim().toLowerCase()));
  const presets = PRESETS.filter((p) => !codes.has(p.code) && !names.has(p.name.toLowerCase()));

  async function run(key: string, fn: () => Promise<void>) {
    setError(null);
    setBusy(key);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setBusy(null);
    }
  }

  function toggle(m: PaymentMethod) {
    const next = !m.is_enabled;
    if (!next && methods.filter((x) => x.is_enabled).length <= 1) return setError(t('pmx_last_one'));
    setMethods((prev) => prev.map((x) => (x.id === m.id ? { ...x, is_enabled: next } : x)));
    run(`t:${m.id}`, async () => {
      try {
        await updatePaymentMethodAction({ id: m.id, isEnabled: next });
      } catch (e) {
        setMethods((prev) => prev.map((x) => (x.id === m.id ? { ...x, is_enabled: m.is_enabled } : x)));
        throw e;
      }
    });
  }

  async function remove(m: PaymentMethod) {
    if (!(await confirmDialog(t('pmx_delete_q').replace('{name}', m.display_name)))) return;
    run(`d:${m.id}`, async () => {
      try {
        await deletePaymentMethodAction(m.id);
      } catch {
        throw new Error(t('pmx_delete_fail'));
      }
      setMethods((prev) => prev.filter((x) => x.id !== m.id));
    });
  }

  function saveName() {
    if (!editing) return;
    const name = editing.name.trim();
    const m = methods.find((x) => x.id === editing.id);
    setEditing(null);
    if (!m || !name || name === m.display_name) return;
    setMethods((prev) => prev.map((x) => (x.id === m.id ? { ...x, display_name: name } : x)));
    run(`n:${m.id}`, () => updatePaymentMethodAction({ id: m.id, displayName: name }));
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= methods.length) return;
    const next = [...methods];
    [next[i], next[j]] = [next[j], next[i]];
    setMethods(next);
    run('order', () => reorderPaymentMethodsAction(next.map((m) => m.id)));
  }

  function add(code: string, name: string) {
    run(`a:${code}`, async () => {
      const created = await createPaymentMethodAction({ code, displayName: name });
      setMethods((prev) => [...prev, created as PaymentMethod]);
      setNewName('');
    });
  }

  return (
    <div className="space-y-5">
      <p className="text-[14px] leading-relaxed text-warm-gray">{t('payment_methods_desc')}</p>

      <ul className="overflow-hidden rounded-2xl border border-ink/10">
        {methods.map((m, i) => {
          const Icon = iconFor(m.code);
          return (
            <li key={m.id} className="flex items-center gap-2 border-b border-ink/[0.06] px-2.5 py-3 last:border-b-0 sm:gap-3 sm:px-3.5">
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0 || busy === 'order'}
                  aria-label={t('pmx_up')}
                  className="flex h-6 w-7 items-center justify-center text-warm-gray disabled:opacity-25"
                >
                  <ChevronUp size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === methods.length - 1 || busy === 'order'}
                  aria-label={t('pmx_down')}
                  className="flex h-6 w-7 items-center justify-center text-warm-gray disabled:opacity-25"
                >
                  <ChevronDown size={18} />
                </button>
              </div>
              <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl min-[420px]:flex ${m.is_enabled ? 'bg-rose-soft text-rose' : 'bg-ink/[0.06] text-warm-gray'}`}>
                <Icon size={20} />
              </span>
              <div className="min-w-0 flex-1">
                {editing?.id === m.id ? (
                  <input
                    autoFocus
                    value={editing.name}
                    onChange={(e) => setEditing({ id: m.id, name: e.target.value })}
                    onBlur={saveName}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveName();
                      if (e.key === 'Escape') setEditing(null);
                    }}
                    className="w-full rounded-lg border border-rose bg-surface px-2.5 py-1.5 text-[15px] font-semibold outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditing({ id: m.id, name: m.display_name })}
                    className="group flex max-w-full items-center gap-1.5 text-left"
                    aria-label={t('pmx_rename')}
                  >
                    <span className={`truncate text-[15px] font-semibold ${m.is_enabled ? 'text-ink' : 'text-warm-gray'}`}>{m.display_name}</span>
                    <Pencil size={13} className="shrink-0 text-warm-gray opacity-60 group-hover:opacity-100" />
                  </button>
                )}
                <p className="mt-0.5 text-[12.5px] text-warm-gray">
                  {i === 0 && m.is_enabled ? <span className="font-medium text-rose">{t('pmx_default')} · </span> : null}
                  {m.is_enabled ? t('pmx_active') : t('pmx_hidden')}
                </p>
              </div>
              <Switch on={m.is_enabled} onClick={() => toggle(m)} label={m.display_name} />
              <button
                type="button"
                onClick={() => remove(m)}
                disabled={busy === `d:${m.id}`}
                aria-label={`${t('pmx_delete')}: ${m.display_name}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-danger hover:bg-danger-soft/40 disabled:opacity-40"
              >
                <Trash2 size={17} />
              </button>
            </li>
          );
        })}
        {methods.length === 0 && <li className="px-4 py-5 text-[14px] text-warm-gray">{t('all_codes_added')}</li>}
      </ul>
      <p className="text-[12.5px] text-warm-gray">{t('pmx_order_hint')}</p>

      {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700">{error}</p>}

      <div className="space-y-3 rounded-2xl bg-porcelain p-4">
        <p className="text-[15px] font-semibold text-ink">{t('add_payment_method')}</p>
        {presets.length > 0 && (
          <div>
            <p className="mb-2 text-[12.5px] text-warm-gray">{t('pmx_quick')}</p>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => add(p.code, p.name)}
                  disabled={!!busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-3.5 py-2 text-[14px] font-medium text-ink hover:border-rose hover:text-rose disabled:opacity-50"
                >
                  <Plus size={14} />
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div>
          <p className="mb-2 text-[12.5px] text-warm-gray">{t('pmx_custom')}</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newName.trim() && generatedCode && !isDuplicate) add(generatedCode, newName.trim());
              }}
              placeholder={t('payment_display_name')}
              className="min-w-0 flex-1 rounded-xl border border-ink/10 bg-surface px-3.5 py-2.5 text-[15px] outline-none focus:border-rose"
            />
            <Button
              onClick={() => add(generatedCode, newName.trim())}
              disabled={!!busy || !newName.trim() || !generatedCode || isDuplicate}
              className="shrink-0"
            >
              {t('add_new')}
            </Button>
          </div>
          {isDuplicate && <p className="mt-1.5 text-[12.5px] text-red-700">{t('all_codes_added')}</p>}
        </div>
      </div>
    </div>
  );
}
