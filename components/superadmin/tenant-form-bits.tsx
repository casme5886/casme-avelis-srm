'use client';

/** Bosh admin paneli formalari uchun umumiy kichik bo'laklar. */

export const fieldCls =
  'h-12 w-full rounded-xl bg-ink/[0.06] px-3.5 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:bg-surface focus:ring-2 focus:ring-rose/40';

export function Section({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[24px] bg-surface">
      <h2 className="border-b border-ink/[0.06] px-5 py-4 text-[19px] font-bold text-ink">{title}</h2>
      <div className="space-y-3 p-4">{children}</div>
      {footer}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block px-1 text-[13px] font-medium uppercase tracking-wide text-warm-gray">{label}</span>
      {children}
      {hint && <span className="mt-1 block px-1 text-[12px] text-warm-gray">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 disabled:opacity-50 ${
        checked ? 'bg-rose' : 'bg-ink/[0.16]'
      }`}
    >
      <span
        className={`block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-200 ${
          checked ? 'translate-x-[20px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid rounded-xl bg-ink/[0.06] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`h-10 rounded-lg text-[15px] font-medium transition ${
            value === o.value ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.08)]' : 'text-ink/60'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function slugify(name: string): string {
  const map: Record<string, string> = { "o'": 'o', "g'": 'g', sh: 'sh', ch: 'ch' };
  let s = name.toLowerCase();
  for (const [k, v] of Object.entries(map)) s = s.split(k).join(v);
  return s
    .replace(/[ʻʼ'`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
}
