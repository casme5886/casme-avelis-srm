'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Warehouse as WarehouseIcon } from 'lucide-react';
import { createWarehouseAction, updateWarehouseAction } from '@/lib/actions/warehouse';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';

type WarehouseRow = {
  id: string;
  name: string;
  is_active: boolean;
  branch_id: string | null;
  branches: { name: string } | null;
};

export function WarehousesManager({
  warehouses,
  branches,
}: {
  warehouses: WarehouseRow[];
  branches: { id: string; name: string }[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function handleCreate() {
    setError(null);
    if (!name.trim()) {
      setError(t('warehouse_name_label'));
      return;
    }
    setIsSubmitting(true);
    try {
      await createWarehouseAction({ name: name.trim(), branchId: branchId || undefined });
      showToast(t('warehouse_created_success'), 'success');
      setName('');
      setBranchId('');
      setIsFormOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleActive(w: WarehouseRow) {
    setTogglingId(w.id);
    try {
      await updateWarehouseAction({ warehouseId: w.id, isActive: !w.is_active });
      showToast(t('warehouse_updated_success'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setTogglingId(null);
    }
  }

  // ✅ YANGI: omborni boshqa filialga o'tkazish — masalan ikkita ombor
  // xato bilan bitta filialga bog'langan bo'lsa (POS sotuvi filial orqali
  // omborni aniqlagani uchun bu chalkashlik/xatoga sabab bo'ladi), buni
  // shu yerdan to'g'irlash mumkin.
  const [changingBranchId, setChangingBranchId] = useState<string | null>(null);

  async function handleChangeBranch(w: WarehouseRow, newBranchId: string) {
    setChangingBranchId(w.id);
    try {
      await updateWarehouseAction({ warehouseId: w.id, branchId: newBranchId || null });
      showToast(t('warehouse_updated_success'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setChangingBranchId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setIsFormOpen((v) => !v)}>
          <Plus size={15} className="mr-1.5" />
          {t('add_warehouse_button')}
        </Button>
      </div>

      {isFormOpen && (
        <Card className="animate-slide-up p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('warehouse_name_label')}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                autoFocus
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('branch_optional')}</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
              >
                <option value="">{t('not_selected')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIsFormOpen(false)}>
              {t('cancel')}
            </Button>
            <Button onClick={handleCreate} disabled={isSubmitting}>
              {isSubmitting ? t('saving') : t('save')}
            </Button>
          </div>
        </Card>
      )}

      {warehouses.length === 0 ? (
        <EmptyState title={t('no_warehouses_yet')} description="" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {warehouses.map((w) => (
            <Card key={w.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <WarehouseIcon size={16} className="text-rose" />
                  {w.name}
                </CardTitle>
                <Badge tone={w.is_active ? 'positive' : 'neutral'}>
                  {w.is_active ? t('active') : t('inactive')}
                </Badge>
              </CardHeader>
              <CardContent>
                <label className="mb-1.5 block text-[13px] font-medium text-warm-gray">{t('change_branch_label')}</label>
                <select
                  value={w.branch_id ?? ''}
                  onChange={(e) => handleChangeBranch(w, e.target.value)}
                  disabled={changingBranchId === w.id}
                  className="mb-3 w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                >
                  <option value="">{t('no_branch_assigned')}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleToggleActive(w)}
                  disabled={togglingId === w.id}
                >
                  {w.is_active ? t('archive') : t('unarchive')}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
