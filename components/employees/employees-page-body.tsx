'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Calculator, ChevronLeft, ChevronRight, Download, MoreHorizontal, Plus, Search, X } from 'lucide-react';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { calculateMonthlyPayrollAction } from '@/lib/actions/employees';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatNumber, formatDateTime } from '@/lib/utils/format';
import { exportToExcel } from '@/lib/utils/export';
import { matchesQuery } from '@/lib/search';

const ROLE_KEY: Record<string, TranslationKey> = {
  admin: 'role_admin',
  menejer: 'role_menejer',
  omborchi: 'role_omborchi',
  kassir: 'role_kassir',
  operator: 'role_operator',
};
const ROLES = ['admin', 'menejer', 'kassir', 'omborchi', 'operator'] as const;
const AVATAR_COLORS = ['bg-rose/15 text-rose', 'bg-sage/15 text-sage', 'bg-amber/15 text-amber', 'bg-sky-500/15 text-sky-600', 'bg-violet-500/15 text-violet-600'];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?';
}

type Status = 'all' | 'active' | 'inactive';

/**
 * Xodimlar (Billz uslubi): qidiruv, holat va rol bo'yicha tezkor filtrlar,
 * toza ro'yxat. KPI hisoblash va Excel — ⋯ menyusida.
 */
export function EmployeesPageBody({
  employees,
  monthSalesMap,
  lastCalculatedMap,
}: {
  employees: any[];
  monthSalesMap: Record<string, number>;
  lastCalculatedMap: Record<string, string>;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showToast } = useToast();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status>('active');
  const [role, setRole] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const counts = useMemo(
    () => ({
      all: employees.length,
      active: employees.filter((e) => e.is_active).length,
      inactive: employees.filter((e) => !e.is_active).length,
    }),
    [employees]
  );
  const roleCounts = useMemo(() => {
    const m: Record<string, number> = {};
    employees.forEach((e) => (m[e.role] = (m[e.role] ?? 0) + 1));
    return m;
  }, [employees]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return employees.filter(
      (e) =>
        (status === 'all' || (status === 'active' ? e.is_active : !e.is_active)) &&
        (!role || e.role === role) &&
        (!s || matchesQuery(s, e.full_name, e.phone))
    );
  }, [employees, q, status, role]);

  async function calculatePayroll() {
    setMenuOpen(false);
    if (!(await confirmDialog(t('confirm_calculate_payroll')))) return;
    setBusy(true);
    try {
      const now = new Date();
      // Sana mahalliy vaqtda yig'iladi (toISOString UTC'ga o'tkazib, oyning 1-kunini oldingi oyning oxiriga surib yuborardi)
      const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const periodStart = `${ym}-01`;
      const periodEnd = `${ym}-${String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, '0')}`;
      const result = await calculateMonthlyPayrollAction({ periodStart, periodEnd });
      showToast(`${result.inserted} ${t('payroll_calculated_success')}`, 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setBusy(false);
    }
  }

  function exportExcel() {
    setMenuOpen(false);
    exportToExcel(
      'xodimlar',
      employees.map((e) => ({
        Ism: e.full_name,
        Telefon: e.phone,
        Rol: t(ROLE_KEY[e.role] ?? 'unknown'),
        Filial: e.branches?.name ?? '',
        Holat: e.is_active ? t('active') : t('inactive'),
        'Bu oylik savdo': monthSalesMap[e.id] ?? 0,
        'Oxirgi hisoblangan': lastCalculatedMap[e.id] ? formatDateTime(lastCalculatedMap[e.id]) : '',
      }))
    );
  }

  const chip = (active: boolean) =>
    `flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[15px] transition-colors ${
      active ? 'border-rose bg-rose/[0.08] font-semibold text-rose' : 'border-ink/10 bg-surface text-ink/75'
    }`;

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-10 sm:mx-auto sm:mt-0 sm:max-w-2xl">
      {/* Sarlavha */}
      <div data-own-header className="rounded-b-[24px] bg-surface px-3 pb-3 sm:rounded-[24px]" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}>
        <div className="flex h-14 items-center gap-1">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push('/menu'))}
            aria-label={t('back')}
            className="-ml-1 flex h-12 w-10 items-center justify-center text-rose"
          >
            <ChevronLeft size={32} />
          </button>
          <h1 className="flex-1 text-[26px] font-bold text-ink">{t('emp_title')}</h1>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="..."
            className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.05] text-rose"
          >
            <MoreHorizontal size={24} />
          </button>
          <Link href="/employees/new" aria-label={t('add_employee')} className="flex h-12 w-12 items-center justify-center rounded-full bg-rose text-white">
            <Plus size={26} />
          </Link>
        </div>
        <div className="relative mt-2">
          <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('emp_search')}
            className="h-[52px] w-full rounded-2xl bg-ink/[0.06] pl-12 pr-10 text-[17px] text-ink outline-none placeholder:text-warm-gray/80"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-warm-gray" aria-label={t('clear')}>
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Filtrlar */}
      <div className="space-y-2 px-3 sm:px-0">
        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {(['active', 'inactive', 'all'] as Status[]).map((k) => (
            <button key={k} type="button" className={chip(status === k)} onClick={() => setStatus(k)}>
              {t(k === 'all' ? 'emp_all' : k === 'active' ? 'active' : 'inactive')}
              <span className="font-data text-[13px] opacity-70">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-0.5">
          <button type="button" className={chip(role === null)} onClick={() => setRole(null)}>
            {t('emp_all_roles')}
          </button>
          {ROLES.filter((r) => roleCounts[r]).map((r) => (
            <button key={r} type="button" className={chip(role === r)} onClick={() => setRole(role === r ? null : r)}>
              {t(ROLE_KEY[r])}
              <span className="font-data text-[13px] opacity-70">{roleCounts[r]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Ro'yxat */}
      <section className="overflow-hidden rounded-[28px] bg-surface">
        {list.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[17px] font-semibold text-ink">{employees.length === 0 ? t('emp_empty') : t('emp_nothing_found')}</p>
            {employees.length === 0 && (
              <Link href="/employees/new" className="mt-4 inline-flex h-12 items-center gap-2 rounded-full bg-rose px-6 text-[16px] font-semibold text-white">
                <Plus size={20} /> {t('add_employee')}
              </Link>
            )}
          </div>
        ) : (
          list.map((e, i) => {
            const sales = monthSalesMap[e.id] ?? 0;
            return (
              <Link
                key={e.id}
                href={`/employees/${e.id}`}
                className="flex items-center gap-3.5 border-b border-ink/[0.06] px-4 py-3.5 transition-colors last:border-b-0 active:bg-ink/[0.03]"
              >
                <div className="relative">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-full text-[16px] font-bold ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}>
                    {initials(e.full_name ?? '')}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-surface ${e.is_active ? 'bg-sage' : 'bg-ink/25'}`}
                    aria-label={e.is_active ? t('active') : t('inactive')}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[17px] font-semibold ${e.is_active ? 'text-ink' : 'text-ink/50'}`}>{e.full_name}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-[14px] text-warm-gray">
                    <span className="rounded-full bg-rose/[0.08] px-2 py-0.5 text-[12px] font-semibold text-rose">{t(ROLE_KEY[e.role] ?? 'unknown')}</span>
                    <span className="truncate font-data">{e.phone}</span>
                  </p>
                  {(sales > 0 || e.branches?.name) && (
                    <p className="mt-0.5 truncate text-[13px] text-warm-gray">
                      {e.branches?.name ? `${e.branches.name}` : ''}
                      {e.branches?.name && sales > 0 ? ' · ' : ''}
                      {sales > 0 ? `${t('emp_month_sales')}: ${formatNumber(sales)} UZS` : ''}
                    </p>
                  )}
                </div>
                <ChevronRight size={20} className="shrink-0 text-ink/25" />
              </Link>
            );
          })
        )}
      </section>

      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40" onClick={() => setMenuOpen(false)}>
            <div
              className="w-full max-w-lg space-y-3 rounded-t-[36px] bg-surface px-4 pt-7"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.5rem)' }}
              onClick={(ev) => ev.stopPropagation()}
            >
              <p className="pb-2 text-center text-[22px] font-bold text-ink">{t('sd_choose_action')}</p>
              <button type="button" disabled={busy} onClick={calculatePayroll} className="flex h-16 w-full items-center gap-4 rounded-2xl bg-ink/[0.05] px-6 text-[17px] font-semibold text-ink/80">
                <Calculator size={20} className="text-rose" /> {t('emp_calc_kpi')}
              </button>
              <button type="button" onClick={exportExcel} className="flex h-16 w-full items-center gap-4 rounded-2xl bg-ink/[0.05] px-6 text-[17px] font-semibold text-ink/80">
                <Download size={20} className="text-rose" /> {t('emp_export')}
              </button>
              <button type="button" onClick={() => setMenuOpen(false)} className="mt-3 h-16 w-full rounded-2xl bg-ink/[0.05] text-[17px] font-semibold text-ink/80">
                {t('close')}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
