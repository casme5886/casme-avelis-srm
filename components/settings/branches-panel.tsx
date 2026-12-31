'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Building, ChevronDown, ChevronUp, CreditCard } from 'lucide-react';
import { createBranchAction, updateBranchAction, createTillAction } from '@/lib/actions/employees';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatPhoneInput } from '@/lib/phone';

type BranchRow = { id: string; name: string; address: string | null; phone: string | null; is_active: boolean };
type TillRow = { id: string; name: string; branch_id: string; is_active: boolean };

export function BranchesPanel({ branches, tills }: { branches: BranchRow[]; tills: TillRow[] }) {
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

  // ✅ YANGI: har bir filialning kassalarini ko'rsatish/yashirish +
  // yangi kassa qo'shish — yangi do'kon ochilganda kamida bitta kassa
  // kerak bo'ladi (aks holda xodimlar POS'ga kira olmaydi).
  const [expandedBranchId, setExpandedBranchId] = useState<string | null>(null);
  const [newTillNames, setNewTillNames] = useState<Record<string, string>>({});
  const [creatingTillFor, setCreatingTillFor] = useState<string | null>(null);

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

  async function handleCreateTill(branchId: string) {
    const tillName = (newTillNames[branchId] ?? '').trim();
    if (!tillName) return;
    setCreatingTillFor(branchId);
    try {
      await createTillAction({ branchId, name: tillName });
      showToast(t('till_created_success'), 'success');
      setNewTillNames((prev) => ({ ...prev, [branchId]: '' }));
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error_occurred'), 'error');
    } finally {
      setCreatingTillFor(null);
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
              className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
              autoFocus
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t('address')}
              className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
              placeholder={t('phone')}
              className="rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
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
          {branches.map((b) => {
            const branchTills = tills.filter((till) => till.branch_id === b.id);
            const isExpanded = expandedBranchId === b.id;
            return (
              <div key={b.id} className="rounded-lg border border-ink/10">
                <div className="flex items-center justify-between px-4 py-3">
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
                    <Badge tone={b.is_active ? 'positive' : 'neutral'}>
                      {b.is_active ? t('active') : t('inactive')}
                    </Badge>
                    <Button size="sm" variant="secondary" onClick={() => handleToggleActive(b)} disabled={togglingId === b.id}>
                      {b.is_active ? t('archive') : t('unarchive')}
                    </Button>
                    <button
                      type="button"
                      onClick={() => setExpandedBranchId(isExpanded ? null : b.id)}
                      aria-label={t('tills_label')}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/60 transition-colors hover:bg-ink/5"
                    >
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="animate-slide-up space-y-2 border-t border-ink/10 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-warm-gray">{t('tills_label')}</p>
                    {branchTills.length === 0 ? (
                      <p className="text-sm text-warm-gray">{t('no_tills_yet')}</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {branchTills.map((till) => (
                          <span
                            key={till.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface px-3 py-1 text-xs font-medium text-ink"
                          >
                            <CreditCard size={12} className="text-warm-gray" />
                            {till.name}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newTillNames[b.id] ?? ''}
                        onChange={(e) => setNewTillNames((prev) => ({ ...prev, [b.id]: e.target.value }))}
                        placeholder={t('till_name_placeholder')}
                        className="flex-1 rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleCreateTill(b.id)}
                        disabled={creatingTillFor === b.id || !(newTillNames[b.id] ?? '').trim()}
                      >
                        {creatingTillFor === b.id ? t('saving') : t('add_till_button')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
