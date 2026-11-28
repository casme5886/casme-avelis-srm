'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Store, Plus, Crown } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { useToast } from '@/lib/hooks/use-toast';
import { Modal } from '@/components/ui/modal';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { SettingsGroup, SettingsRow } from '@/components/settings/ios-list';
import { SettingsSectionPage } from '@/components/settings/settings-section-page';
import { createStoreAction, updateStoreAction, type StoresOverview, type StoreRow } from '@/lib/actions/stores';

type Form = { id?: string; name: string; address: string; phone: string; onlineOrders: boolean };

export function StoresManager({ overview }: { overview: StoresOverview }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState<Form | null>(null);

  const active = overview.stores.filter((s) => s.is_active);
  const inactive = overview.stores.filter((s) => !s.is_active);
  const canAdd = active.length < overview.maxStores;

  async function showLimit() {
    const upgrade = await confirmDialog(
      t('store_limit_msg').replace('{plan}', overview.planName).replace('{n}', String(overview.maxStores)),
      { title: t('store_limit_title'), confirmText: t('store_upgrade'), cancelText: t('close'), destructive: false }
    );
    if (upgrade) router.push('/help');
  }

  function handle(res: { error?: string; limit?: boolean }, okMsg: string) {
    if (res.limit) {
      void showLimit();
      return false;
    }
    if (res.error) {
      showToast(res.error, 'error');
      return false;
    }
    showToast(okMsg, 'success');
    router.refresh();
    return true;
  }

  function save() {
    if (!form) return;
    const f = form;
    start(async () => {
      const res = f.id
        ? await updateStoreAction({ id: f.id, name: f.name, address: f.address, phone: f.phone, onlineOrders: f.onlineOrders })
        : await createStoreAction({ name: f.name, address: f.address, phone: f.phone });
      if (handle(res, f.id ? t('saved_success') : t('store_created'))) setForm(null);
    });
  }

  async function toggleActive(s: StoreRow, value: boolean) {
    if (!value) {
      const ok = await confirmDialog(t('store_disable_msg'), { title: s.name, confirmText: t('store_disable') });
      if (!ok) return;
    }
    start(async () => {
      if (handle(await updateStoreAction({ id: s.id, isActive: value }), t('saved_success'))) setForm(null);
    });
  }

  const sub = (s: StoreRow) =>
    [s.address, `${s.tills} ${t('store_tills_word')}`].filter(Boolean).join(' • ');

  return (
    <SettingsSectionPage titleKey="set_stores">
      <SettingsGroup>
        <div className="flex items-center gap-4 px-5 py-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose/[0.1] text-rose">
            <Crown size={24} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-semibold text-ink">
              {t('store_plan')}: {overview.planName}
            </p>
            <p className="text-[14px] text-warm-gray">
              {t('store_usage').replace('{used}', String(active.length)).replace('{max}', String(overview.maxStores))}
            </p>
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup>
        {active.map((s) => (
          <SettingsRow
            key={s.id}
            icon={<Store size={24} />}
            title={s.name}
            subtitle={sub(s)}
            onClick={() => setForm({ id: s.id, name: s.name, address: s.address ?? '', phone: s.phone ?? '', onlineOrders: s.online_orders })}
          />
        ))}
      </SettingsGroup>

      <button
        type="button"
        onClick={() => (canAdd ? setForm({ name: '', address: '', phone: '', onlineOrders: false }) : void showLimit())}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white active:opacity-70"
      >
        <Plus size={20} /> {t('store_add')}
      </button>

      {inactive.length > 0 && (
        <>
          <p className="px-4 pt-3 text-[13px] font-medium uppercase tracking-wide text-warm-gray">{t('store_disabled_list')}</p>
          <SettingsGroup>
            {inactive.map((s) => (
              <SettingsRow
                key={s.id}
                icon={<Store size={24} className="text-warm-gray" />}
                title={s.name}
                subtitle={t('store_disabled_hint')}
                right={
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => toggleActive(s, true)}
                    className="rounded-full bg-rose/[0.12] px-3.5 py-1.5 text-[14px] font-semibold text-rose"
                  >
                    {t('store_enable')}
                  </button>
                }
              />
            ))}
          </SettingsGroup>
        </>
      )}

      <Modal isOpen={!!form} onClose={() => setForm(null)} title={form?.id ? t('store_edit') : t('store_new')} size="sm">
        {form && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {(['name', 'address', 'phone'] as const).map((k) => (
              <div key={k}>
                <label className="mb-1.5 block px-1 text-[13px] font-medium uppercase tracking-wide text-warm-gray">
                  {t(`store_field_${k}` as const)}
                </label>
                <input
                  value={form[k]}
                  required={k === 'name'}
                  inputMode={k === 'phone' ? 'tel' : undefined}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  className="w-full rounded-xl bg-ink/[0.06] px-3.5 py-3 text-[16px] text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-rose/40"
                />
              </div>
            ))}
            {form.id && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.04] px-3.5 py-3">
                <div className="min-w-0">
                  <p className="text-[16px] text-ink">{t('store_online_orders')}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-warm-gray">{t('store_online_orders_hint')}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.onlineOrders}
                  onClick={() => setForm({ ...form, onlineOrders: !form.onlineOrders })}
                  className={`inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${
                    form.onlineOrders ? 'bg-rose' : 'bg-ink/[0.16]'
                  }`}
                >
                  <span
                    className={`block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-200 ${
                      form.onlineOrders ? 'translate-x-[20px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}
            <button
              type="submit"
              disabled={pending || form.name.trim().length < 2}
              className="mt-2 h-[52px] w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
            >
              {pending ? t('saving') : form.id ? t('save') : t('store_create_btn')}
            </button>
            {form.id && active.length > 1 && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  const s = overview.stores.find((x) => x.id === form.id);
                  if (s) void toggleActive(s, false);
                }}
                className="h-12 w-full rounded-2xl bg-danger/[0.1] text-[16px] font-semibold text-danger"
              >
                {t('store_disable')}
              </button>
            )}
          </form>
        )}
      </Modal>
    </SettingsSectionPage>
  );
}
