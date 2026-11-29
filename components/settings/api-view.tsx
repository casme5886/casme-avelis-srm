'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, KeyRound, Lock, Trash2 } from 'lucide-react';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';
import { Toggle } from '@/components/superadmin/tenant-form-bits';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { createApiKeyAction, revokeApiKeyAction, type ApiKeyRow } from '@/lib/actions/api-keys';

const field = 'h-12 w-full rounded-2xl bg-ink/[0.05] px-4 text-[17px] text-ink outline-none focus:ring-2 focus:ring-rose/30';

const ENDPOINTS: { path: string; key: 'api_ep_me' | 'api_ep_products' | 'api_ep_categories' | 'api_ep_warehouses' | 'api_ep_stock' | 'api_ep_orders' | 'api_ep_order' | 'api_ep_customers'; params?: string }[] = [
  { path: '/api/v1/me', key: 'api_ep_me' },
  { path: '/api/v1/products', key: 'api_ep_products', params: 'updated_since, sku, barcode, q, include_inactive' },
  { path: '/api/v1/categories', key: 'api_ep_categories' },
  { path: '/api/v1/warehouses', key: 'api_ep_warehouses' },
  { path: '/api/v1/stock', key: 'api_ep_stock', params: 'warehouse_id, product_id, sku, in_stock, updated_since' },
  { path: '/api/v1/orders', key: 'api_ep_orders', params: 'from, to, updated_since, status, warehouse_id, customer_id' },
  { path: '/api/v1/orders/{id}', key: 'api_ep_order' },
  { path: '/api/v1/customers', key: 'api_ep_customers', params: 'phone, q, updated_since' },
];

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose/[0.1] text-rose active:scale-95"
      aria-label="Copy"
    >
      {done ? <Check size={18} /> : <Copy size={18} />}
    </button>
  );
}

export function ApiView({ enabled, keys }: { enabled: boolean; keys: ApiKeyRow[] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState('');
  const [write, setWrite] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);

  function create() {
    start(async () => {
      const r = await createApiKeyAction({ name, write });
      if ('error' in r && r.error) return showToast(r.error, 'error');
      setFresh((r as { key: string }).key);
      setName('');
      setWrite(false);
      router.refresh();
    });
  }

  async function revoke(k: ApiKeyRow) {
    if (!(await confirmDialog(t('api_revoke_confirm').replace('{name}', k.name), { confirmText: t('api_revoke') }))) return;
    start(async () => {
      const r = await revokeApiKeyAction(k.id);
      if ('error' in r && r.error) return showToast(r.error, 'error');
      router.refresh();
    });
  }

  const example = `curl ${origin || 'https://...'}/api/v1/products?limit=10 \\\n  -H "Authorization: Bearer mk_live_..."`;

  return (
    <SettingsSectionPage titleKey="set_api">
      <SectionCard>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose/[0.1] text-rose">
            <KeyRound size={22} />
          </span>
          <div>
            <p className="text-[17px] font-semibold text-ink">{t('api_intro_title')}</p>
            <p className="mt-1 text-[15px] leading-snug text-warm-gray">{t('api_intro_text')}</p>
          </div>
        </div>
      </SectionCard>

      {!enabled ? (
        <SectionCard>
          <div className="flex items-center gap-3 text-warm-gray">
            <Lock size={20} />
            <p className="text-[15px]">{t('api_module_off')}</p>
          </div>
        </SectionCard>
      ) : (
        <>
          {fresh && (
            <SectionCard>
              <p className="text-[15px] font-semibold text-ink">{t('api_new_key_title')}</p>
              <p className="mt-1 text-[14px] text-warm-gray">{t('api_new_key_hint')}</p>
              <div className="mt-3 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-2xl bg-ink/[0.05] px-4 py-3 font-mono text-[13px] text-ink">{fresh}</code>
                <CopyButton text={fresh} />
              </div>
              <button type="button" onClick={() => setFresh(null)} className="mt-3 text-[15px] font-medium text-rose">
                {t('api_saved_it')}
              </button>
            </SectionCard>
          )}

          <SectionCard>
            <p className="text-[17px] font-semibold text-ink">{t('api_create')}</p>
            <input className={`${field} mt-3`} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('api_name_ph')} maxLength={60} />
            <div className="mt-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[15px] text-ink">{t('api_write_scope')}</p>
                <p className="text-[13px] text-warm-gray">{t('api_write_scope_hint')}</p>
              </div>
              <Toggle checked={write} onChange={setWrite} />
            </div>
            <button
              type="button"
              disabled={pending || !name.trim()}
              onClick={create}
              className="mt-4 h-12 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
            >
              {t('api_create_btn')}
            </button>
          </SectionCard>

          <SectionCard>
            <p className="text-[17px] font-semibold text-ink">{t('api_keys')}</p>
            {keys.length === 0 ? (
              <p className="mt-2 text-[15px] text-warm-gray">{t('api_no_keys')}</p>
            ) : (
              <ul className="mt-2 divide-y divide-ink/[0.06]">
                {keys.map((k) => (
                  <li key={k.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[16px] font-medium text-ink">{k.name}</p>
                      <p className="truncate font-mono text-[13px] text-warm-gray">{k.prefix}…</p>
                      <p className="text-[13px] text-warm-gray">
                        {k.scopes.includes('write') ? t('api_scope_rw') : t('api_scope_r')} ·{' '}
                        {k.last_used_at ? `${t('api_last_used')}: ${new Date(k.last_used_at).toLocaleString()}` : t('api_never_used')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => revoke(k)}
                      disabled={pending}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-red-500 hover:bg-red-50"
                      aria-label={t('api_revoke')}
                    >
                      <Trash2 size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}

      <SectionCard>
        <p className="text-[17px] font-semibold text-ink">{t('api_docs')}</p>
        <p className="mt-1 text-[14px] text-warm-gray">{t('api_docs_hint')}</p>
        <div className="mt-3 flex items-start gap-2">
          <pre className="min-w-0 flex-1 overflow-x-auto rounded-2xl bg-ink/[0.05] px-4 py-3 font-mono text-[12px] leading-relaxed text-ink">{example}</pre>
          <CopyButton text={example} />
        </div>
        <ul className="mt-4 space-y-3">
          {ENDPOINTS.map((e) => (
            <li key={e.path}>
              <p className="font-mono text-[13px] text-ink">
                <span className="mr-2 rounded-md bg-sage/15 px-1.5 py-0.5 text-[11px] font-semibold text-sage">GET</span>
                {e.path}
              </p>
              <p className="mt-0.5 text-[14px] text-warm-gray">{t(e.key)}</p>
              {e.params && <p className="mt-0.5 font-mono text-[12px] text-warm-gray">{e.params}</p>}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] leading-snug text-warm-gray">{t('api_docs_footer')}</p>
      </SectionCard>
    </SettingsSectionPage>
  );
}
