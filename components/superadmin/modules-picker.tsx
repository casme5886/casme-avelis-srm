'use client';

import { MODULES, moduleInPlan, moduleOn } from '@/lib/tenant/plans';
import { formatNumber } from '@/lib/utils/format';
import { Toggle } from './tenant-form-bits';

/**
 * Tarif modullari: tarifga kiradiganlari va alohida qo'shiladiganlari.
 * Tarifdan tashqari yoqilgan modul oylik narxga qo'shiladi.
 */
export function ModulesPicker({
  plan,
  modules,
  onChange,
}: {
  plan: string;
  modules: Record<string, boolean>;
  onChange: (m: Record<string, boolean>) => void;
}) {
  const included = MODULES.filter((m) => moduleInPlan(m.key, plan));
  const extra = MODULES.filter((m) => !moduleInPlan(m.key, plan));

  const row = (m: (typeof MODULES)[number], inPlan: boolean) => {
    const on = moduleOn(modules, m.key);
    return (
      <div key={m.key} className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.04] px-4 py-3">
        <span className="min-w-0">
          <span className="block text-[16px] text-ink">{m.label}</span>
          {inPlan ? (
            !on && <span className="text-[13px] text-warm-gray">Tarifga kiradi, lekin o&apos;chirilgan</span>
          ) : (
            <span className={`text-[13px] ${on ? 'font-semibold text-rose' : 'text-warm-gray'}`}>
              {on ? 'Qo\'shimcha: ' : ''}+{formatNumber(m.addon)} so&apos;m / oy
            </span>
          )}
        </span>
        <Toggle checked={on} onChange={(v) => onChange({ ...modules, [m.key]: v })} />
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <p className="px-1 pt-1 text-[13px] font-medium text-warm-gray">{plan} tarifiga kiradi</p>
      {included.map((m) => row(m, true))}
      {extra.length > 0 && (
        <>
          <p className="px-1 pt-3 text-[13px] font-medium text-warm-gray">Qo&apos;shimcha imkoniyatlar — alohida yoqiladi</p>
          {extra.map((m) => row(m, false))}
        </>
      )}
    </div>
  );
}
