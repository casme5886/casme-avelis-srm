'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Building } from 'lucide-react';
import { createBranchAction, updateBranchAction } from '@/lib/actions/employees';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type BranchRow = { id: string; name: string; address: string | null; phone: string | null; is_active: boolean };

export function BranchesPanel({ branches }: { branches: BranchRow[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function handleCreate() {
    setError(null);
    if (!name.trim()) {
      setError(t('branch_name_label'));
      return;
    }
    setIsSubmitting(true);
    try {
      await createBranchAction({ name: name.trim(), address: address || undefined, phone: phone || undefined });
      showToast(t('branch_created_success'), 'success');
      setName('');
      setAddress('');
      setPhone('');
      setIsFormOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleActive(b: BranchRow) {
    setTogglingId(b.id);
    try {
      await updateBranchAction({ branchId: b.id, isActive: !b.is_active });
      showToast(t('branch_updated_success'), 'success');
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" variant="secondary" onClick={() => setIsFormOpen((v) => !v)}>
          <Plus size={14} className="mr-1.5" />
          {t('add_branch_button')}
        </Button>
      </div>

      {isFormOpen && (
        <div className="animate-slide-up space-y-3 rounded-lg border border-ink/10 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('branch_name_label')}
              className="rounded-lg border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
              autoFocus
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t('address')}
              className="rounded-lg border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t('phone')}
              className="rounded-lg border border-ink/10 px-3 py-2 text-sm outline-none focus:border-rose"
            />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setIsFormOpen(false)}>
              {t('cancel')}
            </Button>
            <Button size="sm" onClick={handleCreate} disabled={isSubmitting}>
              {isSubmitting ? t('saving') : t('save')}
            </Button>
          </div>
        </div>
      )}

      {branches.length === 0 ? (
        <p className="py-4 text-center text-sm text-warm-gray">{t('no_branches_yet')}</p>
      ) : (
        <div className="space-y-2">
          {branches.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-lg border border-ink/10 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Building size={15} className="text-warm-gray" />
                <div>
                  <p className="text-sm font-medium text-ink">{b.name}</p>
                  {(b.address || b.phone) && (
                    <p className="text-xs text-warm-gray">{[b.address, b.phone].filter(Boolean).join(' · ')}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={b.is_active ? 'positive' : 'neutral'}>{b.is_active ? t('active') : t('inactive')}</Badge>
                <Button size="sm" variant="secondary" onClick={() => handleToggleActive(b)} disabled={togglingId === b.id}>
                  {b.is_active ? t('archive') : t('unarchive')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
