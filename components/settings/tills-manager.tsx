'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Monitor, Pencil, Trash2, Plus, UserRound } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { createTillAction, updateTillAction, deleteTillAction, setUseTillsAction } from '@/lib/actions/employees';
import { SettingsGroup } from '@/components/settings/ios-list';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';

type Branch = { id: string; name: string };
type Till = { id: string; name: string; branch_id: string; is_active: boolean };

/** iOS uslubidagi almashtirgich — tizimning urg'u rangida */
function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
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

export function TillsManager({ branches, tills, useTills }: { branches: Branch[]; tills: Till[]; useTills: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [newName, setNewName] = useState<Record<string, string>>({});

  const sorted = (list: Till[]) => [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  function run(fn: () => Promise<unknown>, okMsg: string) {
    start(async () => {
      try {
        const res = (await fn()) as { error?: string } | undefined;
        if (res && typeof res === 'object' && 'error' in res && res.error) {
          showToast(res.error, 'error');
          return;
        }
        showToast(okMsg, 'success');
        router.refresh();
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), 'error');
      }
    });
  }

  return (
    <SettingsSectionPage titleKey="set_tills">
      <SettingsGroup>
        <div className="flex items-center gap-3 px-5 py-4">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${useTills ? 'bg-rose/10 text-rose' : 'bg-ink/[0.06] text-warm-gray'}`}>
            <Monitor size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-semibold text-ink">Kassalar bilan ishlash</p>
            <p className="text-[13px] leading-snug text-warm-gray">
              {useTills ? "Yoqilgan — kassir xodim biror kassaga biriktiriladi" : "O'chirilgan — har bir xodim o'z nomidan sotadi"}
            </p>
          </div>
          <Switch checked={useTills} disabled={pending} onChange={(v) => run(() => setUseTillsAction(v), v ? 'Kassalar yoqildi' : "Kassalar o'chirildi")} />
        </div>
      </SettingsGroup>
      {!useTills && (
        <div className="mx-1 flex gap-3 rounded-2xl bg-rose/[0.07] p-4">
          <UserRound size={20} className="mt-0.5 shrink-0 text-rose" />
          <p className="text-[14px] leading-snug text-ink">
            Kassa tanlash shart emas: xodim yaratishda kassa so&apos;ralmaydi, har bir xodim Sotuv bo&apos;limida o&apos;z profilidan savdo qiladi.
            Smena va hisobotlar xodim nomi bilan yuritiladi.
          </p>
        </div>
      )}
      <div className={useTills ? 'space-y-2' : 'pointer-events-none space-y-2 opacity-45'} aria-disabled={!useTills}>
      <p className="px-4 text-[14px] text-warm-gray">{t('tills_hint')}</p>
      {branches.map((b) => {
        const list = sorted(tills.filter((x) => x.branch_id === b.id));
        return (
          <div key={b.id} className="space-y-2">
            <p className="px-4 pt-3 text-[13px] font-medium uppercase tracking-wide text-warm-gray">{b.name}</p>
            <SettingsGroup>
              {list.map((till) => (
                <div key={till.id} className="flex items-center gap-3 border-t border-ink/[0.06] px-5 py-3.5 first:border-t-0">
                  <Monitor size={22} className={till.is_active ? 'text-rose' : 'text-warm-gray'} />
                  {editing === till.id ? (
                    <form
                      className="flex flex-1 gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = editName.trim();
                        if (!name) return;
                        setEditing(null);
                        run(() => updateTillAction({ tillId: till.id, name }), t('saved_success'));
                      }}
                    >
                      <input
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="min-w-0 flex-1 rounded-xl bg-ink/[0.06] px-3 py-2 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/40"
                      />
                      <button type="submit" className="px-2 text-[15px] font-semibold text-rose">
                        {t('save')}
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className={`min-w-0 flex-1 truncate text-[17px] ${till.is_active ? 'text-ink' : 'text-warm-gray line-through'}`}>
                        {till.name}
                      </span>
                      <button
                        type="button"
                        aria-label={t('edit')}
                        onClick={() => {
                          setEditing(till.id);
                          setEditName(till.name);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-warm-gray hover:bg-ink/[0.05]"
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('delete')}
                        disabled={pending}
                        onClick={async () => {
                          const ok = await confirmDialog(t('till_delete_confirm'), {
                            title: till.name,
                            confirmText: t('confirm_delete'),
                          });
                          if (!ok) return;
                          run(() => deleteTillAction(till.id), t('deleted_success'));
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-danger/80 hover:bg-danger/10"
                      >
                        <Trash2 size={17} />
                      </button>
                      <Switch
                        checked={till.is_active}
                        disabled={pending}
                        onChange={(v) => run(() => updateTillAction({ tillId: till.id, isActive: v }), t('saved_success'))}
                      />
                    </>
                  )}
                </div>
              ))}
              <form
                className="flex items-center gap-3 border-t border-ink/[0.06] px-5 py-3 first:border-t-0"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = (newName[b.id] ?? '').trim();
                  if (!name) return;
                  setNewName((p) => ({ ...p, [b.id]: '' }));
                  run(() => createTillAction({ branchId: b.id, name }), t('till_created_success'));
                }}
              >
                <Plus size={22} className="text-rose" />
                <input
                  value={newName[b.id] ?? ''}
                  onChange={(e) => setNewName((p) => ({ ...p, [b.id]: e.target.value }))}
                  placeholder={t('till_new_placeholder')}
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-[17px] text-ink outline-none placeholder:text-rose/70"
                />
                {(newName[b.id] ?? '').trim() && (
                  <button type="submit" disabled={pending} className="text-[15px] font-semibold text-rose">
                    {t('add')}
                  </button>
                )}
              </form>
            </SettingsGroup>
          </div>
        );
      })}
      </div>
    </SettingsSectionPage>
  );
}
