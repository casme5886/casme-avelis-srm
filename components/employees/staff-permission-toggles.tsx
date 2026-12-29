'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateEmployeeAction } from '@/lib/actions/employees';
import { useTranslation } from '@/lib/i18n/language-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-rose' : 'bg-ink/15'}`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

/** Ikki ruxsat: kassada ulgurji savdo va tan narxni ko'rish. Controlled (yaratish formasi uchun). */
type PermV = { canWholesale: boolean; canSeeCost: boolean; canManageShift: boolean; canWriteOff: boolean };

export function StaffPermissionFields({
  canWholesale,
  canSeeCost,
  canManageShift,
  canWriteOff,
  onChange,
  disabled,
  onlyShift,
}: PermV & {
  onChange: (v: PermV) => void;
  disabled?: boolean;
  /** Admin uchun — qolgan ruxsatlar avtomatik bor, faqat smena ko'rsatiladi */
  onlyShift?: boolean;
}) {
  const cur = { canWholesale, canSeeCost, canManageShift, canWriteOff };
  const { t } = useTranslation();
  return (
    <div className="divide-y divide-ink/[0.06] rounded-xl border border-ink/10">
      {!onlyShift && (
      <>
      <label className="flex items-center justify-between gap-4 px-4 py-3">
        <span>
          <span className="block text-sm font-medium text-ink">{t('perm_wholesale')}</span>
          <span className="block text-xs text-warm-gray">{t('perm_wholesale_hint')}</span>
        </span>
        <Switch checked={canWholesale} disabled={disabled} onChange={(v) => onChange({ ...cur, canWholesale: v })} />
      </label>
      <label className="flex items-center justify-between gap-4 px-4 py-3">
        <span>
          <span className="block text-sm font-medium text-ink">{t('perm_see_cost')}</span>
          <span className="block text-xs text-warm-gray">{t('perm_see_cost_hint')}</span>
        </span>
        <Switch checked={canSeeCost} disabled={disabled} onChange={(v) => onChange({ ...cur, canSeeCost: v })} />
      </label>
      </>
      )}
      <label className="flex items-center justify-between gap-4 px-4 py-3">
        <span>
          <span className="block text-sm font-medium text-ink">{t('perm_shift')}</span>
          <span className="block text-xs text-warm-gray">{t('perm_shift_hint')}</span>
        </span>
        <Switch checked={canManageShift} disabled={disabled} onChange={(v) => onChange({ ...cur, canManageShift: v })} />
      </label>
      <label className="flex items-center justify-between gap-4 px-4 py-3">
        <span>
          <span className="block text-sm font-medium text-ink">{t('perm_write_off')}</span>
          <span className="block text-xs text-warm-gray">{t('perm_write_off_hint')}</span>
        </span>
        <Switch checked={canWriteOff} disabled={disabled} onChange={(v) => onChange({ ...cur, canWriteOff: v })} />
      </label>
    </div>
  );
}

/** Xodim sahifasidagi bo'lim — o'zgartirilishi bilan saqlanadi. */
export function StaffPermissionsSection({
  employeeId,
  role,
  initial,
}: {
  employeeId: string;
  role: string;
  initial: PermV;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('perm_section')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {(
          <>
            {role === 'admin' && <p className="text-sm text-warm-gray">{t('perm_admin_all')}</p>}
            <StaffPermissionFields
              {...v}
              onlyShift={role === 'admin'}
              disabled={saving}
              onChange={async (next) => {
                const prev = v;
                setV(next);
                setSaving(true);
                setError(null);
                try {
                  await updateEmployeeAction({ employeeId, ...next });
                  router.refresh();
                } catch (e) {
                  setV(prev);
                  setError(e instanceof Error ? e.message : t('error_occurred'));
                } finally {
                  setSaving(false);
                }
              }}
            />
            {error && <p className="text-sm text-red-700">{error}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
