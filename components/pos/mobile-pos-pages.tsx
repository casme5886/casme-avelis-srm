'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronDown, Search, Plus, Check, CalendarDays, Tag, X } from 'lucide-react';
import { getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js/min';
import { formatPhoneInput, phoneE164 } from '@/lib/phone';
import { listCustomersAction, createCustomerAction } from '@/lib/actions/customers';
import { CustomerQrScan, QrIcon } from '@/components/customers/customer-qr-scan';
import { useVisualViewport } from '@/lib/hooks/use-visual-viewport';
import { useTranslation } from '@/lib/i18n/language-context';
import { matchesQuery } from '@/lib/search';

// ---------------------------------------------------------------------
// Telefon kassasining to'liq ekranli oynalari (Billz uslubi):
// Mijoz, Yangi mijoz, Davlat, Sotuvchi, Chegirma, Izoh + Promokod varag'i.
// ---------------------------------------------------------------------

export type PickedCustomer = { id: string; fullName: string; phone: string; bonusBalance: number };

/** To'liq ekranli oyna: tepada oq panel (chap / sarlavha / o'ng). */
export function FullPage({
  title,
  left,
  right,
  children,
}: {
  title: string;
  left: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-porcelain animate-fade-in">
      <div className="rounded-b-[24px] bg-surface px-4 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.75rem)' }}>
        <div className="relative flex h-12 items-center justify-center">
          <div className="absolute left-0 flex items-center">{left}</div>
          <h2 className="max-w-[55%] truncate text-[19px] font-bold text-ink">{title}</h2>
          <div className="absolute right-0 flex items-center">{right}</div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-8 pt-3">{children}</div>
    </div>
  );
}

export function BackButton({ onClick, label }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="flex h-11 items-center gap-0.5 pr-2 text-[17px] font-medium text-rose">
      <ChevronLeft size={30} />
      {label}
    </button>
  );
}

function TextAction({ label, onClick, disabled, muted }: { label: string; onClick: () => void; disabled?: boolean; muted?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`h-11 px-1 text-[17px] font-medium disabled:text-warm-gray/50 ${muted ? 'text-ink/60' : 'text-rose'}`}
    >
      {label}
    </button>
  );
}

const card = 'overflow-hidden rounded-[24px] bg-surface';
const field =
  'h-14 w-full rounded-2xl bg-ink/[0.06] px-4 text-[17px] text-ink outline-none placeholder:text-warm-gray/80 focus:ring-2 focus:ring-rose/50';

// ============================================================ MIJOZ
export function CustomerPage({
  onBack,
  onPick,
}: {
  onBack: () => void;
  onPick: (c: PickedCustomer) => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<{ id: string; full_name: string; phone: string; bonus_balance: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const my = ++seq.current;
    const term = q.trim();
    const timer = setTimeout(
      async () => {
        setLoading(true);
        try {
          const { data } = await listCustomersAction(term.length >= 2 ? { searchTerm: term, pageSize: 30 } : { pageSize: 30 });
          if (my === seq.current) setRows(data as any);
        } catch {
          if (my === seq.current) setRows([]);
        } finally {
          if (my === seq.current) setLoading(false);
        }
      },
      term ? 250 : 0
    );
    return () => clearTimeout(timer);
  }, [q]);

  if (creating) {
    return (
      <NewCustomerPage
        initialName={/\d/.test(q) ? '' : q}
        initialPhone={/\d/.test(q) ? q.replace(/\D/g, '') : ''}
        onCancel={() => setCreating(false)}
        onSaved={onPick}
      />
    );
  }

  return (
    <FullPage title={t('pm_customer')} left={<BackButton onClick={onBack} label={t('pm_back')} />}>
      <div className={card}>
        <div className="p-3">
          <div className="relative">
            <Search size={22} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input type="search"
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('pm_customer_search')}
              className={`${field} pl-12`}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex w-full items-center gap-3 border-t border-ink/[0.06] px-5 py-4 text-[17px] font-medium text-rose"
        >
          <Plus size={24} />
          {t('pm_new_customer_add')}
        </button>
        <CustomerQrScan
          onAdded={(c) => onPick({ id: c.id, fullName: c.full_name, phone: c.phone, bonusBalance: c.bonus_balance })}
          render={(open, busy) => (
            <button
              type="button"
              onClick={open}
              disabled={busy}
              className="flex w-full items-center gap-3 border-t border-ink/[0.06] px-5 py-4 text-[17px] font-medium text-rose"
            >
              <QrIcon size={24} />
              {t('cq_scan')}
            </button>
          )}
        />
        {rows.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onPick({ id: c.id, fullName: c.full_name, phone: c.phone, bonusBalance: Number(c.bonus_balance) || 0 })}
            className="block w-full border-t border-ink/[0.06] px-5 py-3 text-left active:bg-ink/[0.04]"
          >
            <p className="text-[17px] text-ink/85">{c.full_name}</p>
            <p className="text-[16px] text-warm-gray">{c.phone}</p>
          </button>
        ))}
        {!loading && rows.length === 0 && (
          <p className="border-t border-ink/[0.06] px-5 py-6 text-center text-[15px] text-warm-gray">{t('pm_nothing_found')}</p>
        )}
      </div>
    </FullPage>
  );
}

// ======================================================= YANGI MIJOZ
const PRIORITY: CountryCode[] = ['UZ', 'KZ', 'KG', 'TJ'];

function flagOf(code: string) {
  return code.toUpperCase().replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
}

function PhoneField({
  country,
  value,
  onCountry,
  onChange,
}: {
  country: CountryCode;
  value: string;
  onCountry: () => void;
  onChange: (digits: string) => void;
}) {
  // «90 123 45 67» — bo'sh joy bilan (qavs va chiziqchasiz), davlat uzunligidan oshmaydi
  const code = getCountryCallingCode(country);
  const display = useMemo(() => {
    const full = formatPhoneInput(`+${code}${value}`);
    return full.startsWith(`+${code}`) ? full.slice(code.length + 1).trim() : value;
  }, [code, value]);
  return (
    <div className="flex h-14 overflow-hidden rounded-2xl bg-ink/[0.06]">
      <button type="button" onClick={onCountry} className="flex shrink-0 items-center gap-2 border-r border-ink/[0.08] pl-4 pr-3">
        <span className="text-[22px] leading-none">{flagOf(country)}</span>
        <span className="text-[17px] font-medium text-ink/80">+{getCountryCallingCode(country)}</span>
        <ChevronDown size={20} className="text-warm-gray" />
      </button>
      <input
        inputMode="tel"
        value={display}
        onChange={(e) => onChange(phoneE164(`+${code}${e.target.value.replace(/\D/g, '')}`).slice(code.length + 1))}
        placeholder={country === 'UZ' ? 'XX XXX XX XX' : ''}
        className="min-w-0 flex-1 bg-transparent px-3.5 text-[17px] text-ink outline-none placeholder:text-warm-gray/70"
      />
    </div>
  );
}

function CountryPage({ selected, onBack, onPick }: { selected: CountryCode; onBack: () => void; onPick: (c: CountryCode) => void }) {
  const { t, language } = useTranslation() as any;
  const names = useMemo(() => {
    try {
      return new Intl.DisplayNames([language === 'ru' ? 'ru' : 'en'], { type: 'region' });
    } catch {
      return null;
    }
  }, [language]);
  const nameOf = (c: string) => names?.of(c) ?? c;
  const rest = useMemo(
    () => getCountries().filter((c) => !PRIORITY.includes(c)).sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [names]
  );

  const Row = ({ c }: { c: CountryCode }) => (
    <button type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
      <span className="text-[24px] leading-none">{flagOf(c)}</span>
      <span className="flex-1 text-[17px] text-ink/80">
        {nameOf(c)} (+{getCountryCallingCode(c)})
      </span>
      {c === selected && <Check size={22} className="text-rose" />}
    </button>
  );

  return (
    <FullPage title={t('pm_choose_region')} left={<BackButton onClick={onBack} />}>
      <div className={`${card} space-y-3 p-3`}>
        <div className="rounded-2xl bg-ink/[0.05] py-1">
          {PRIORITY.map((c) => (
            <Row key={c} c={c} />
          ))}
        </div>
        <div className="rounded-2xl bg-ink/[0.05] py-1">
          {rest.map((c) => (
            <Row key={c} c={c} />
          ))}
        </div>
      </div>
    </FullPage>
  );
}

export function NewCustomerPage({
  initialName,
  initialPhone,
  onCancel,
  onSaved,
}: {
  initialName: string;
  initialPhone: string;
  onCancel: () => void;
  onSaved: (c: PickedCustomer) => void;
}) {
  const { t } = useTranslation();
  const [first, setFirst] = useState(initialName);
  const [last, setLast] = useState('');
  const [phones, setPhones] = useState<{ country: CountryCode; digits: string }[]>([
    { country: 'UZ', digits: initialPhone.replace(/^998/, '') },
  ]);
  const [countryFor, setCountryFor] = useState<number | null>(null);
  const [birth, setBirth] = useState('');
  const [gender, setGender] = useState<'erkak' | 'ayol'>('erkak');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const full = (p: { country: CountryCode; digits: string }) => `+${getCountryCallingCode(p.country)}${p.digits}`;
  const valid = first.trim().length >= 2 && phones[0].digits.length >= 7;

  async function save() {
    if (!valid) return;
    setSaving(true);
    setErr(null);
    try {
      const res: any = await createCustomerAction({
        fullName: `${first.trim()} ${last.trim()}`.trim(),
        phone: full(phones[0]),
        gender,
        source: 'offline',
        birthDate: birth || undefined,
        extraPhones: phones.slice(1).filter((p) => p.digits.length >= 7).map(full),
      });
      if (res?.customer) {
        onSaved({ id: res.customer.id, fullName: res.customer.full_name, phone: res.customer.phone, bonusBalance: 0 });
      } else if (res?.existingCustomerId) {
        // Shu raqamli mijoz bor — o'shani tanlaymiz.
        onSaved({ id: res.existingCustomerId, fullName: res.warning?.split(': ').pop() ?? first, phone: full(phones[0]), bonusBalance: 0 });
      } else {
        setErr(t('error_occurred'));
      }
    } catch (e) {
      setErr(e instanceof Error && !/Server Components/.test(e.message) ? e.message : t('error_occurred'));
    } finally {
      setSaving(false);
    }
  }

  if (countryFor !== null) {
    return (
      <CountryPage
        selected={phones[countryFor].country}
        onBack={() => setCountryFor(null)}
        onPick={(c) => {
          setPhones(phones.map((p, i) => (i === countryFor ? { ...p, country: c } : p)));
          setCountryFor(null);
        }}
      />
    );
  }

  return (
    <FullPage
      title={t('pm_new_customer')}
      left={<TextAction label={t('cancel')} onClick={onCancel} muted />}
      right={<TextAction label={saving ? '…' : t('save')} onClick={save} disabled={!valid || saving} />}
    >
      <div className="space-y-3">
        <section className={card}>
          <h3 className="border-b border-ink/[0.06] px-5 py-4 text-[22px] font-bold text-ink">{t('pm_main')}</h3>
          <div className="grid grid-cols-2 gap-2.5 border-b border-ink/[0.06] p-3">
            <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder={t('pm_first_name')} className={field} />
            <input value={last} onChange={(e) => setLast(e.target.value)} placeholder={t('pm_last_name')} className={field} />
          </div>
          <div className="space-y-2.5 p-3">
            {phones.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <PhoneField
                    country={p.country}
                    value={p.digits}
                    onCountry={() => setCountryFor(i)}
                    onChange={(d) => setPhones(phones.map((x, j) => (j === i ? { ...x, digits: d } : x)))}
                  />
                </div>
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => setPhones(phones.filter((_, j) => j !== i))}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-warm-gray"
                    aria-label="×"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            ))}
            {phones.length < 4 && (
              <button
                type="button"
                onClick={() => setPhones([...phones, { country: 'UZ', digits: '' }])}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-ink/[0.06] text-[17px] font-semibold text-ink/75"
              >
                <Plus size={24} className="text-rose" />
                {t('pm_add_phone')}
              </button>
            )}
          </div>
        </section>

        <section className={card}>
          <h3 className="border-b border-ink/[0.06] px-5 py-4 text-[22px] font-bold text-ink">{t('pm_more')}</h3>
          <div className="space-y-3 p-3">
            <label className="relative flex h-14 items-center rounded-2xl bg-ink/[0.06] px-4">
              <span className={`flex-1 text-[17px] ${birth ? 'text-ink' : 'text-warm-gray/80'}`}>
                {birth ? birth.split('-').reverse().join('.') : t('pm_birthday')}
              </span>
              <CalendarDays size={24} className="text-rose" fill="currentColor" stroke="white" />
              {/* iPhone'da tizimning g'ildirakli sana tanlagichi ochiladi */}
              <input
                type="date"
                value={birth}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setBirth(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
            <div className="grid grid-cols-2 rounded-2xl bg-ink/[0.06] p-1">
              {(['erkak', 'ayol'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`h-12 rounded-xl text-[17px] font-medium transition ${
                    gender === g ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.08)]' : 'text-ink/60'
                  }`}
                >
                  {t(g === 'erkak' ? 'pm_male' : 'pm_female')}
                </button>
              ))}
            </div>
          </div>
        </section>
        {err && <p className="px-2 text-center text-[15px] text-danger">{err}</p>}
      </div>
    </FullPage>
  );
}

// ========================================================== SOTUVCHI
const DOTS = ['bg-red-500', 'bg-orange-500', 'bg-amber-400', 'bg-emerald-500', 'bg-sky-500', 'bg-violet-500', 'bg-pink-500'];

export function SellerPage({
  sellers,
  selectedId,
  onBack,
  onPick,
}: {
  sellers: { id: string; fullName: string }[] | null;
  selectedId: string | null;
  onBack: () => void;
  onPick: (s: { id: string; fullName: string }) => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const list = (sellers ?? []).filter((s) => matchesQuery(q, s.fullName));
  return (
    <FullPage title={t('pm_seller')} left={<BackButton onClick={onBack} label={t('pm_back')} />}>
      <div className={card}>
        <div className="p-3">
          <div className="relative">
            <Search size={22} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('pm_seller_search')} className={`${field} pl-12`} />
          </div>
        </div>
        {sellers === null && <p className="border-t border-ink/[0.06] px-5 py-6 text-center text-warm-gray">…</p>}
        {list.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onPick(s)}
            className="flex w-full items-center gap-3.5 border-t border-ink/[0.06] px-5 py-4 text-left"
          >
            <span className={`h-7 w-7 shrink-0 rounded-full ${DOTS[i % DOTS.length]}`} />
            <span className="flex-1 text-[17px] text-ink/85">{s.fullName}</span>
            {s.id === selectedId && <Check size={22} className="text-rose" />}
          </button>
        ))}
      </div>
    </FullPage>
  );
}

// ========================================================== CHEGIRMA
export function DiscountPage({
  initialMode,
  initialValue,
  onBack,
  onApply,
  subtotal = 0,
}: {
  initialMode: 'percent' | 'amount';
  initialValue: string;
  /** Savatdagi jami (chegirmasiz) — UZS rejimida tayyor summalarni taklif qilish uchun */
  subtotal?: number;
  onBack: () => void;
  onApply: (mode: 'percent' | 'amount', value: string) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState(initialMode);
  const [value, setValue] = useState(initialValue);
  const ok = Number(value) > 0 && (mode === 'amount' || Number(value) <= 100);
  return (
    <FullPage
      title={t('pm_discount')}
      left={<BackButton onClick={onBack} label={t('pm_back')} />}
      right={<TextAction label={t('pm_add')} onClick={() => onApply(mode, value)} disabled={!ok} />}
    >
      <div className={`${card} p-5`}>
        <h3 className="mb-4 text-[22px] font-bold text-ink">{t('pm_enter_discount')}</h3>
        <div className="flex gap-2.5">
          <input
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
            placeholder={mode === 'amount' ? t('pos_pay_amount_ph') : t('pm_enter_discount')}
            className={`${field} min-w-0 flex-1`}
          />
          <div className="grid w-[132px] shrink-0 grid-cols-2 rounded-2xl bg-ink/[0.06] p-1">
            {(['percent', 'amount'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-xl text-[15px] font-semibold ${mode === m ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.08)]' : 'text-ink/60'}`}
              >
                {m === 'percent' ? '%' : 'UZS'}
              </button>
            ))}
          </div>
        </div>
        {mode === 'percent' && (
          <div className="mt-3 grid grid-cols-4 gap-2">
            {[15, 30, 50, 75].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setValue(String(p))}
                className={`h-10 rounded-full border text-[15px] font-semibold ${
                  value === String(p) ? 'border-rose bg-rose text-white' : 'border-ink/10 bg-ink/[0.04] text-rose'
                }`}
              >
                {p}%
              </button>
            ))}
          </div>
        )}
        {mode === 'amount' && subtotal > 0 && (
          // Billz'dagidek: foizlardan kelib chiqib to'lanadigan summa takliflari
          <div className="mt-3 flex flex-wrap gap-2">
            {[15, 30, 50, 75].map((p) => {
              const raw = subtotal * (1 - p / 100);
              const pay = subtotal >= 10000 ? Math.round(raw / 1000) * 1000 : Math.round(raw);
              const v = String(pay);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setValue(v)}
                  className={`flex h-10 items-center gap-1.5 rounded-full border px-4 text-[15px] font-semibold ${
                    value === v ? 'border-rose bg-rose text-white' : 'border-ink/10 bg-ink/[0.04] text-rose'
                  }`}
                >
                  {pay.toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} UZS
                  <span className={`text-[12px] font-medium ${value === v ? 'text-white/80' : 'text-warm-gray'}`}>−{p}%</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </FullPage>
  );
}

// ============================================================== IZOH
export function NotePage({ initial, onBack, onApply }: { initial: string; onBack: () => void; onApply: (v: string) => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState(initial);
  return (
    <FullPage
      title={t('pm_note')}
      left={<BackButton onClick={onBack} label={t('pm_back')} />}
      right={<TextAction label={t('pm_add')} onClick={() => onApply(v.trim())} disabled={!v.trim()} />}
    >
      <div className={`${card} p-5`}>
        <h3 className="mb-4 text-[22px] font-bold text-ink">{t('pm_enter_note')}</h3>
        <textarea
          autoFocus
          rows={4}
          maxLength={500}
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder={t('pm_note_placeholder')}
          className="w-full resize-none rounded-2xl bg-ink/[0.06] px-4 py-3.5 text-[17px] text-ink outline-none placeholder:text-warm-gray/80 focus:ring-2 focus:ring-rose/50"
        />
      </div>
    </FullPage>
  );
}

// ===================================================== PROMOKOD varag'i
export function PromoSheet({ initial, onClose, onApply }: { initial: string; onClose: () => void; onApply: (v: string) => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState(initial);
  const vv = useVisualViewport();
  return (
    <div className="fixed inset-0 z-[55] flex flex-col justify-end" style={vv ? { top: vv.top, height: vv.height, bottom: 'auto' } : undefined}>
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        className="relative rounded-t-[32px] bg-surface px-5 pt-7 animate-slide-up"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
      >
        <div className="flex flex-col items-center text-center">
          <Tag size={34} className="text-rose" fill="currentColor" stroke="white" />
          <h3 className="mt-3 text-[24px] font-bold text-ink">{t('pm_promo')}</h3>
          <p className="mt-1 text-[16px] text-ink/60">{t('pm_enter_promo')}</p>
        </div>
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value.toUpperCase())}
          placeholder={t('pm_enter_promo')}
          className={`${field} mt-5 uppercase placeholder:normal-case`}
        />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="h-[58px] rounded-full bg-ink/[0.06] text-[17px] font-semibold text-ink/75">
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => onApply(v.trim())}
            disabled={!v.trim()}
            className="h-[58px] rounded-full bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
          >
            {t('pm_apply')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ================================================ TO'LOV SUMMASI varag'i
function fmt(n: number) {
  return Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');
}

export function PayAmountSheet({
  title,
  remaining,
  initial,
  allowOver,
  onClose,
  onAdd,
}: {
  title: string;
  /** Shu usul uchun to'lanishi kerak bo'lgan qoldiq */
  remaining: number;
  initial?: number;
  /** Naqd — mijoz ko'proq berishi mumkin (qaytim) */
  allowOver: boolean;
  onClose: () => void;
  onAdd: (v: number) => void;
}) {
  const { t } = useTranslation();
  const [raw, setRaw] = useState(String(Math.round(initial ?? remaining)));
  const value = Number(raw) || 0;
  const left = Math.max(remaining - value, 0);
  const over = !allowOver && value > remaining + 0.01;
  const chips = remaining > 0 ? [remaining / 4, remaining / 2, remaining].map((v) => Math.round(v)) : [];

  const vv = useVisualViewport();
  return (
    <div className="fixed inset-0 z-[55] flex flex-col justify-end" style={vv ? { top: vv.top, height: vv.height, bottom: 'auto' } : undefined}>
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        className="relative rounded-t-[32px] bg-surface px-5 pt-7 animate-slide-up"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
      >
        <div className="text-center">
          <h3 className="text-[24px] font-bold text-ink">{title}</h3>
          <p className="mt-1 text-[16px] text-warm-gray">
            {t('pm_due')}: {fmt(left)} UZS
          </p>
        </div>
        <label className="mt-5 flex h-14 items-center rounded-2xl bg-ink/[0.06] px-4 ring-2 ring-rose/60">
          <input
            autoFocus
            inputMode="numeric"
            value={raw ? fmt(Number(raw)) : ''}
            onChange={(e) => setRaw(e.target.value.replace(/\D/g, '').slice(0, 13))}
            className="min-w-0 flex-1 bg-transparent text-[18px] font-medium text-ink outline-none"
          />
          <span className="text-[17px] text-warm-gray">UZS</span>
        </label>
        {over && <p className="mt-2 text-center text-[14px] text-danger">{t('pm_too_much')}</p>}
        {chips.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {chips.map((c, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setRaw(String(c))}
                className="h-10 rounded-full border border-ink/10 bg-ink/[0.04] px-4 text-[15px] font-medium text-rose"
              >
                {fmt(c)} UZS
              </button>
            ))}
          </div>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="h-[58px] rounded-full bg-ink/[0.06] text-[17px] font-semibold text-ink/75">
            {t('pm_return')}
          </button>
          <button
            type="button"
            onClick={() => onAdd(value)}
            disabled={!(value > 0) || over}
            className="h-[58px] rounded-full bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
          >
            {t('pm_add')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ================================================ ERKIN NARX varag'i
export function FreePriceSheet({
  name,
  suggested,
  onClose,
  onApply,
}: {
  name: string;
  suggested: number;
  onClose: () => void;
  onApply: (price: number) => void;
}) {
  const { t } = useTranslation();
  const [raw, setRaw] = useState(suggested > 0 ? String(Math.round(suggested)) : '');
  const value = Number(raw) || 0;
  const vv = useVisualViewport();
  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end sm:items-center sm:justify-center" style={vv ? { top: vv.top, height: vv.height, bottom: 'auto' } : undefined}>
      <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        className="relative w-full rounded-t-[32px] bg-surface px-5 pt-7 animate-slide-up sm:max-w-md sm:rounded-[28px] sm:pb-6"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
      >
        <div className="text-center">
          <h3 className="text-[22px] font-bold text-ink">{t('free_price_title')}</h3>
          <p className="mt-1 line-clamp-2 text-[15px] text-warm-gray">{name}</p>
        </div>
        <label className="mt-5 flex h-14 items-center rounded-2xl bg-ink/[0.06] px-4 ring-2 ring-rose/60">
          <input
            autoFocus
            inputMode="numeric"
            value={raw ? fmt(Number(raw)) : ''}
            onChange={(e) => setRaw(e.target.value.replace(/\D/g, '').slice(0, 13))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && value > 0) onApply(value);
            }}
            className="min-w-0 flex-1 bg-transparent text-[20px] font-semibold text-ink outline-none"
          />
          <span className="text-[17px] text-warm-gray">UZS</span>
        </label>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="h-[58px] rounded-full bg-ink/[0.06] text-[17px] font-semibold text-ink/75">
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => onApply(value)}
            disabled={!(value > 0)}
            className="h-[58px] rounded-full bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
          >
            {t('pm_add')}
          </button>
        </div>
      </div>
    </div>
  );
}
