'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, AlertTriangle, BookOpen, Check, ChevronDown, Copy, Eye, KeyRound, Lock, PenLine, Plus, Send, ShieldCheck, Trash2, Webhook } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';
import { Toggle } from '@/components/superadmin/tenant-form-bits';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import {
  createApiKeyAction,
  createWebhookAction,
  deleteWebhookAction,
  getApiKeyLogsAction,
  getWebhookDeliveriesAction,
  revokeApiKeyAction,
  testWebhookAction,
  updateWebhookAction,
  type ApiKeyRow,
  type ApiLogRow,
  type DeliveryRow,
  type WebhookRow,
} from '@/lib/actions/api-keys';

const field = 'h-12 w-full rounded-2xl bg-ink/[0.05] px-4 text-[17px] text-ink outline-none focus:ring-2 focus:ring-rose/30';
const RESOURCES = ['products', 'stock', 'orders', 'customers'] as const;
const EVENTS = ['order.created', 'order.updated', 'stock.changed', 'product.updated'] as const;
const EXPIRY = [null, 30, 90, 365] as const;

const resKey = (r: string) => `api_res_${r}` as TranslationKey;
const evKey = (e: string) => `api_ev_${e.replace('.', '_')}` as TranslationKey;

type Data = { enabled: boolean; keys: ApiKeyRow[]; webhooks: WebhookRow[]; warehouses: { id: string; name: string }[] };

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

function CopyWide({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-rose text-[15px] font-semibold text-white active:scale-[0.98]"
    >
      {done ? <Check size={18} /> : <Copy size={18} />} {label}
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full px-3.5 py-2 text-[14px] font-medium transition-colors ${on ? 'bg-rose text-white' : 'bg-ink/[0.05] text-ink'}`}
    >
      {children}
    </button>
  );
}

function ago(iso: string, t: (k: TranslationKey) => string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return t('api_ago_now');
  if (m < 60) return t('api_ago_min').replace('{n}', String(m));
  const h = Math.round(m / 60);
  if (h < 24) return t('api_ago_h').replace('{n}', String(h));
  return t('api_ago_d').replace('{n}', String(Math.round(h / 24)));
}

const fmt = (iso: string) => new Date(iso).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function StatusPill({ code }: { code: number | null }) {
  const ok = code != null && code >= 200 && code < 300;
  return (
    <span className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${ok ? 'bg-sage/15 text-sage' : 'bg-red-50 text-red-600'}`}>
      {code || 'ERR'}
    </span>
  );
}

/* ------------------------------------------------------------------ kalitlar */

function NewKeyForm({ warehouses, onCreated }: { warehouses: Data['warehouses']; onCreated: (key: string) => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState('');
  const [write, setWrite] = useState(false);
  const [res, setRes] = useState<string[]>([...RESOURCES]);
  const [wh, setWh] = useState<string[]>([]);
  const [exp, setExp] = useState<number | null>(null);
  const [ips, setIps] = useState('');
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  function submit() {
    start(async () => {
      const r = await createApiKeyAction({ name, write, resources: res, warehouseIds: wh, expiresDays: exp, ips });
      if ('error' in r && r.error) return showToast(r.error, 'error');
      onCreated((r as { key: string }).key);
      router.refresh();
    });
  }

  const Opt = ({ on, onClick, icon, title, desc, tone }: { on: boolean; onClick: () => void; icon: React.ReactNode; title: string; desc: string; tone: string }) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors ${on ? 'border-rose bg-rose/[0.05]' : 'border-ink/[0.08] bg-surface'}`}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-warm-gray">{desc}</span>
      </span>
      <span className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-rose bg-rose text-white' : 'border-ink/20'}`}>
        {on && <Check size={12} strokeWidth={3} />}
      </span>
    </button>
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-[14px] font-semibold text-ink">{t('api_step_name')}</p>
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('api_name_ph')} maxLength={60} autoFocus />
      </div>

      <div>
        <p className="mb-2 text-[14px] font-semibold text-ink">{t('api_step_access')}</p>
        <div className="space-y-2">
          <Opt on={!write} onClick={() => setWrite(false)} icon={<Eye size={20} />} tone="bg-sage/15 text-sage" title={t('api_scope_r')} desc={t('api_r_desc')} />
          <Opt on={write} onClick={() => setWrite(true)} icon={<PenLine size={20} />} tone="bg-amber/15 text-amber" title={t('api_scope_rw')} desc={t('api_rw_desc')} />
        </div>
        <p className="mb-2 mt-4 text-[13px] font-medium text-warm-gray">{t('api_sections')}</p>
        <div className="flex flex-wrap gap-2">
          {RESOURCES.map((r) => (
            <Chip key={r} on={res.includes(r)} onClick={() => setRes(toggle(res, r))}>
              {t(resKey(r))}
            </Chip>
          ))}
        </div>
      </div>

      <details className="group rounded-2xl bg-ink/[0.03] p-3.5">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[14px] font-semibold text-ink">
          {t('api_step_more')}
          <ChevronDown size={18} className="text-warm-gray transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3 space-y-4">
          {warehouses.length > 1 && (
            <div>
              <p className="mb-2 text-[13px] font-medium text-warm-gray">{t('api_warehouses')}</p>
              <div className="flex flex-wrap gap-2">
                <Chip on={wh.length === 0} onClick={() => setWh([])}>
                  {t('api_all')}
                </Chip>
                {warehouses.map((w) => (
                  <Chip key={w.id} on={wh.includes(w.id)} onClick={() => setWh(toggle(wh, w.id))}>
                    {w.name}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="mb-2 text-[13px] font-medium text-warm-gray">{t('api_expiry')}</p>
            <div className="flex flex-wrap gap-2">
              {EXPIRY.map((d) => (
                <Chip key={String(d)} on={exp === d} onClick={() => setExp(d)}>
                  {d ? t('api_days').replace('{n}', String(d)) : t('api_no_expiry')}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-medium text-warm-gray">{t('api_ips')}</p>
            <input className={field} value={ips} onChange={(e) => setIps(e.target.value)} placeholder={t('api_ips_ph')} inputMode="url" />
            <p className="mt-1.5 text-[12px] text-warm-gray">{t('api_ips_hint')}</p>
          </div>
        </div>
      </details>

      <button
        type="button"
        disabled={pending || !name.trim() || !res.length}
        onClick={submit}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
      >
        <KeyRound size={18} /> {t('api_create_btn')}
      </button>
    </div>
  );
}

function KeyItem({ k, warehouses }: { k: ApiKeyRow; warehouses: Data['warehouses'] }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [logs, setLogs] = useState<ApiLogRow[] | null>(null);
  const [pending, start] = useTransition();
  const expired = k.expires_at && new Date(k.expires_at).getTime() < Date.now();
  const write = k.scopes.includes('write');

  useEffect(() => {
    if (open && !logs) void getApiKeyLogsAction(k.id).then(setLogs);
  }, [open, logs, k.id]);

  async function revoke() {
    if (!(await confirmDialog(t('api_revoke_confirm').replace('{name}', k.name), { confirmText: t('api_revoke') }))) return;
    start(async () => {
      const r = await revokeApiKeyAction(k.id);
      if ('error' in r && r.error) return showToast(r.error, 'error');
      router.refresh();
    });
  }

  const sections = k.resources?.length ? k.resources.map((r) => t(resKey(r))).join(', ') : t('api_all');
  const whNames = k.warehouse_ids?.length
    ? k.warehouse_ids.map((id) => warehouses.find((w) => w.id === id)?.name ?? '—').join(', ')
    : t('api_all');

  return (
    <li className="rounded-2xl border border-ink/[0.07] bg-surface p-3.5">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[17px] font-bold ${
            expired ? 'bg-ink/[0.06] text-warm-gray' : write ? 'bg-amber/15 text-amber' : 'bg-sage/15 text-sage'
          }`}
        >
          {(k.name.trim()[0] || 'K').toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[16px] font-semibold text-ink">{k.name}</p>
            {expired ? (
              <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600">{t('api_expired')}</span>
            ) : (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-sage/10 px-2 py-0.5 text-[11px] font-semibold text-sage">
                <span className="h-1.5 w-1.5 rounded-full bg-sage" />
                {t('api_active')}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
            <span className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium ${write ? 'bg-amber/10 text-amber' : 'bg-sage/10 text-sage'}`}>
              {write ? <PenLine size={11} /> : <Eye size={11} />}
              {write ? t('api_scope_rw') : t('api_scope_r')}
            </span>
            <span className="rounded-md bg-ink/[0.05] px-1.5 py-0.5 font-mono text-ink/70">{k.prefix}…</span>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-warm-gray">
            <Activity size={12} />
            {t('api_req24').replace('{n}', String(k.req24))}
            {k.err24 > 0 && <span className="text-red-600">· {t('api_err24').replace('{n}', String(k.err24))}</span>}
            <span>· {k.last_used_at ? ago(k.last_used_at, t) : t('api_never_used')}</span>
          </p>
        </div>
        <ChevronDown size={18} className={`shrink-0 text-warm-gray transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-3 space-y-3 rounded-2xl bg-ink/[0.03] p-3 text-[14px]">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <dt className="text-warm-gray">{t('api_sections')}</dt>
            <dd className="text-ink">{sections}</dd>
            <dt className="text-warm-gray">{t('api_warehouses')}</dt>
            <dd className="text-ink">{whNames}</dd>
            <dt className="text-warm-gray">{t('api_expiry')}</dt>
            <dd className="text-ink">{k.expires_at ? new Date(k.expires_at).toLocaleDateString() : t('api_no_expiry')}</dd>
            <dt className="text-warm-gray">{t('api_ips')}</dt>
            <dd className="break-all font-mono text-[13px] text-ink">{k.allowed_ips?.join(', ') || t('api_any_ip')}</dd>
            <dt className="text-warm-gray">{t('api_last_used')}</dt>
            <dd className="text-ink">{k.last_used_at ? fmt(k.last_used_at) : t('api_never_used')}</dd>
          </dl>

          <div>
            <p className="mb-1.5 font-medium text-ink">{t('api_log')}</p>
            {!logs ? (
              <p className="text-warm-gray">…</p>
            ) : logs.length === 0 ? (
              <p className="text-warm-gray">{t('api_log_empty')}</p>
            ) : (
              <ul className="space-y-1.5">
                {logs.map((l) => (
                  <li key={l.id} className="flex items-start gap-2">
                    <StatusPill code={l.status} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-[12px] text-ink">
                        {l.method} {l.path}
                      </p>
                      <p className="text-[12px] text-warm-gray">
                        {fmt(l.created_at)} · {l.ms} ms{l.ip ? ` · ${l.ip}` : ''}
                        {l.error ? <span className="text-red-600"> · {l.error}</span> : null}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button type="button" onClick={revoke} disabled={pending} className="flex items-center gap-2 text-[15px] font-medium text-red-600">
            <Trash2 size={16} /> {t('api_revoke')}
          </button>
        </div>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ webhooklar */

function NewWebhookForm({ onCreated }: { onCreated: (secret: string) => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [url, setUrl] = useState('https://');
  const [events, setEvents] = useState<string[]>(['order.created', 'stock.changed']);

  function submit() {
    start(async () => {
      const r = await createWebhookAction({ url, events });
      if ('error' in r && r.error) return showToast(r.error, 'error');
      onCreated((r as { secret: string }).secret);
      router.refresh();
    });
  }

  return (
    <div className="mt-3 space-y-4 rounded-2xl border border-ink/[0.08] p-4">
      <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.uz/merko-webhook" inputMode="url" />
      <div>
        <p className="mb-2 text-[14px] font-medium text-ink">{t('api_events')}</p>
        <div className="flex flex-wrap gap-2">
          {EVENTS.map((e) => (
            <Chip key={e} on={events.includes(e)} onClick={() => setEvents(events.includes(e) ? events.filter((x) => x !== e) : [...events, e])}>
              {t(evKey(e))}
            </Chip>
          ))}
        </div>
      </div>
      <button
        type="button"
        disabled={pending || url.length < 12 || !events.length}
        onClick={submit}
        className="h-12 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
      >
        {t('api_wh_add_btn')}
      </button>
    </div>
  );
}

function WebhookItem({ h }: { h: WebhookRow }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<DeliveryRow[] | null>(null);
  const [pending, start] = useTransition();
  const healthy = h.is_active && (h.last_status == null || (h.last_status >= 200 && h.last_status < 300));

  useEffect(() => {
    if (open && !rows) void getWebhookDeliveriesAction(h.id).then(setRows);
  }, [open, rows, h.id]);

  function test() {
    start(async () => {
      const r = await testWebhookAction(h.id);
      if ('ok' in r && r.ok) showToast(t('api_wh_test_ok').replace('{s}', String(r.status)));
      else showToast(t('api_wh_test_fail').replace('{e}', ('error' in r && r.error) || '—'), 'error');
      router.refresh();
    });
  }

  function setActive(v: boolean) {
    start(async () => {
      await updateWebhookAction(h.id, { is_active: v });
      router.refresh();
    });
  }

  async function remove() {
    if (!(await confirmDialog(t('api_wh_delete_confirm'), { confirmText: t('api_revoke') }))) return;
    start(async () => {
      await deleteWebhookAction(h.id);
      router.refresh();
    });
  }

  return (
    <li className="py-3">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${!h.is_active ? 'bg-ink/20' : healthy ? 'bg-sage' : 'bg-red-500'}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-[14px] text-ink">{h.url}</p>
          <p className="truncate text-[13px] text-warm-gray">{h.events.map((e) => t(evKey(e))).join(', ')}</p>
          <p className="text-[13px] text-warm-gray">
            {!h.is_active
              ? t('api_wh_paused')
              : h.last_sent_at
                ? `${t('api_wh_last')}: ${fmt(h.last_sent_at)} · ${h.last_status || 'ERR'}`
                : t('api_never_used')}
            {h.pending > 0 && ` · ${t('api_wh_pending').replace('{n}', String(h.pending))}`}
          </p>
        </div>
        <ChevronDown size={18} className={`text-warm-gray transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-3 space-y-3 rounded-2xl bg-ink/[0.03] p-3 text-[14px]">
          {h.last_error && <p className="text-red-600">{h.last_error}</p>}
          <div className="flex items-center justify-between">
            <span className="text-ink">{t('api_wh_active')}</span>
            <Toggle checked={h.is_active} onChange={setActive} disabled={pending} />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={test}
              disabled={pending}
              className="flex h-10 items-center gap-2 rounded-xl bg-rose/[0.1] px-3 text-[14px] font-medium text-rose disabled:opacity-40"
            >
              <Send size={15} /> {t('api_wh_test')}
            </button>
            <button type="button" onClick={remove} disabled={pending} className="flex h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-medium text-red-600">
              <Trash2 size={15} /> {t('api_revoke')}
            </button>
          </div>
          <div>
            <p className="mb-1.5 font-medium text-ink">{t('api_wh_deliveries')}</p>
            {!rows ? (
              <p className="text-warm-gray">…</p>
            ) : rows.length === 0 ? (
              <p className="text-warm-gray">{t('api_log_empty')}</p>
            ) : (
              <ul className="space-y-1.5">
                {rows.map((d) => (
                  <li key={d.id} className="flex items-start gap-2">
                    {d.status === 'pending' && !d.attempts ? (
                      <span className="rounded-md bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-warm-gray">…</span>
                    ) : (
                      <StatusPill code={d.status === 'sent' ? (d.response_status ?? 200) : d.response_status} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[12px] text-ink">{d.event}</p>
                      <p className="text-[12px] text-warm-gray">
                        {fmt(d.created_at)}
                        {d.attempts > 1 ? ` · ${t('api_wh_attempts').replace('{n}', String(d.attempts))}` : ''}
                        {d.status !== 'sent' && d.error ? <span className="text-red-600"> · {d.error}</span> : null}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ sahifa */

const ENDPOINTS: { m: 'GET' | 'POST'; path: string; key: TranslationKey; params?: string }[] = [
  { m: 'GET', path: '/api/v1/me', key: 'api_ep_me' },
  { m: 'GET', path: '/api/v1/products', key: 'api_ep_products', params: 'updated_since, sku, barcode, q, include_inactive' },
  { m: 'GET', path: '/api/v1/categories', key: 'api_ep_categories' },
  { m: 'GET', path: '/api/v1/warehouses', key: 'api_ep_warehouses' },
  { m: 'GET', path: '/api/v1/stock', key: 'api_ep_stock', params: 'warehouse_id, product_id, sku, in_stock, updated_since' },
  { m: 'GET', path: '/api/v1/orders', key: 'api_ep_orders', params: 'from, to, updated_since, status, channel, warehouse_id, customer_id' },
  { m: 'GET', path: '/api/v1/orders/{id}', key: 'api_ep_order', params: '?by=external' },
  { m: 'POST', path: '/api/v1/orders', key: 'api_ep_order_create' },
  { m: 'GET', path: '/api/v1/customers', key: 'api_ep_customers', params: 'phone, q, updated_since' },
];

const ORDER_EXAMPLE = `{
  "external_id": "SITE-1001",
  "customer": { "phone": "+998901234567", "name": "Aziza" },
  "items": [ { "sku": "A-100", "quantity": 2 } ],
  "payments": [ { "type": "karta", "amount": 250000 } ],
  "delivery_address": "Toshkent, Chilonzor 5",
  "fulfill": false
}`;

export function ApiView({ data }: { data: Data }) {
  const { t } = useTranslation();
  const [secret, setSecret] = useState<{ kind: 'key' | 'webhook'; value: string } | null>(null);
  const [newKey, setNewKey] = useState(false);
  const [newHook, setNewHook] = useState(false);
  const [tab, setTab] = useState<'keys' | 'webhooks' | 'docs'>('keys');
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);

  const base = `${origin || 'https://app.merko.uz'}/api/v1`;
  const example = `curl ${base}/products?limit=10 \\\n  -H "Authorization: Bearer mk_live_..."`;
  const activeKeys = data.keys.filter((k) => !(k.expires_at && new Date(k.expires_at).getTime() < Date.now()));
  const req24 = data.keys.reduce((a, k) => a + (k.req24 || 0), 0);
  const err24 = data.keys.reduce((a, k) => a + (k.err24 || 0), 0);

  const tabs: { id: typeof tab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'keys', label: t('api_tab_keys'), icon: <KeyRound size={16} />, count: data.keys.length },
    { id: 'webhooks', label: t('api_tab_webhooks'), icon: <Webhook size={16} />, count: data.webhooks.length },
    { id: 'docs', label: t('api_tab_docs'), icon: <BookOpen size={16} /> },
  ];

  return (
    <SettingsSectionPage titleKey="set_api">
      {/* Kirish: nima bu va umumiy holat */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-rose to-[#6d5dfc] p-5 text-white shadow-[0_8px_24px_-12px_rgb(79_70_229/0.6)]">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
            <ShieldCheck size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-[18px] font-bold">{t('api_intro_title')}</p>
            <p className="mt-1 text-[14px] leading-snug text-white/80">{t('api_intro_text')}</p>
          </div>
        </div>
        {data.enabled && (
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { v: activeKeys.length, l: t('api_stat_keys') },
              { v: req24, l: t('api_stat_req') },
              { v: err24, l: t('api_stat_err'), warn: err24 > 0 },
            ].map((x) => (
              <div key={x.l} className="rounded-2xl bg-white/[0.12] px-3 py-2.5">
                <p className={`font-data text-[22px] font-bold leading-none ${x.warn ? 'text-amber-200' : ''}`}>{x.v.toLocaleString('ru-RU')}</p>
                <p className="mt-1 text-[11px] leading-tight text-white/75">{x.l}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {!data.enabled ? (
        <SectionCard>
          <div className="flex items-center gap-3 text-warm-gray">
            <Lock size={20} />
            <p className="text-[15px]">{t('api_module_off')}</p>
          </div>
        </SectionCard>
      ) : (
        <>
          {secret && (
            <section className="rounded-3xl border-2 border-amber/40 bg-amber/[0.06] p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber/15 text-amber">
                  <AlertTriangle size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold text-ink">{secret.kind === 'key' ? t('api_new_key_title') : t('api_wh_secret_title')}</p>
                  <p className="mt-0.5 text-[14px] leading-snug text-warm-gray">{secret.kind === 'key' ? t('api_new_key_hint') : t('api_wh_secret_hint')}</p>
                </div>
              </div>
              <code className="mt-3 block break-all rounded-2xl bg-surface px-4 py-3 font-mono text-[13px] text-ink shadow-inner">{secret.value}</code>
              <div className="mt-3 flex gap-2">
                <CopyWide text={secret.value} label={t('api_copy_key')} />
                <button type="button" onClick={() => setSecret(null)} className="h-12 flex-1 rounded-2xl bg-ink/[0.06] text-[15px] font-semibold text-ink">
                  {t('api_saved_it')}
                </button>
              </div>
            </section>
          )}

          {/* Bo'limlar */}
          <div className="flex gap-1 rounded-2xl bg-ink/[0.05] p-1">
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setTab(x.id)}
                className={`flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-[14px] font-semibold transition-colors ${
                  tab === x.id ? 'bg-surface text-ink shadow-sm' : 'text-warm-gray'
                }`}
              >
                {x.icon}
                <span className="truncate">{x.label}</span>
                {x.count != null && x.count > 0 && (
                  <span className={`rounded-full px-1.5 text-[11px] ${tab === x.id ? 'bg-rose/10 text-rose' : 'bg-ink/[0.06]'}`}>{x.count}</span>
                )}
              </button>
            ))}
          </div>

          {tab === 'keys' && (
            <SectionCard>
              <button
                type="button"
                onClick={() => setNewKey(true)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-rose/30 text-[15px] font-semibold text-rose active:bg-rose/[0.04]"
              >
                <Plus size={18} /> {t('api_create')}
              </button>
              {data.keys.length === 0 ? (
                <div className="py-8 text-center">
                  <KeyRound size={32} className="mx-auto text-ink/20" />
                  <p className="mt-2 text-[15px] text-warm-gray">{t('api_no_keys')}</p>
                </div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {data.keys.map((k) => (
                    <KeyItem key={k.id} k={k} warehouses={data.warehouses} />
                  ))}
                </ul>
              )}
            </SectionCard>
          )}

          {tab === 'webhooks' && (
            <SectionCard>
              <p className="text-[14px] leading-snug text-warm-gray">{t('api_wh_intro')}</p>
              <button
                type="button"
                onClick={() => setNewHook(!newHook)}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-rose/30 text-[15px] font-semibold text-rose"
              >
                <Plus size={18} /> {t('api_wh_add')}
              </button>
              {newHook && (
                <NewWebhookForm
                  onCreated={(sec) => {
                    setSecret({ kind: 'webhook', value: sec });
                    setNewHook(false);
                  }}
                />
              )}
              {data.webhooks.length === 0 ? (
                !newHook && (
                  <div className="py-8 text-center">
                    <Webhook size={32} className="mx-auto text-ink/20" />
                    <p className="mt-2 text-[15px] text-warm-gray">{t('api_log_empty')}</p>
                  </div>
                )
              ) : (
                <ul className="mt-2 divide-y divide-ink/[0.06]">
                  {data.webhooks.map((h) => (
                    <WebhookItem key={h.id} h={h} />
                  ))}
                </ul>
              )}
            </SectionCard>
          )}
        </>
      )}

      {(tab === 'docs' || !data.enabled) && (
        <SectionCard>
          <p className="text-[17px] font-semibold text-ink">{t('api_docs')}</p>
          <p className="mt-1 text-[14px] text-warm-gray">{t('api_docs_hint')}</p>

          <p className="mb-1.5 mt-4 text-[13px] font-medium text-warm-gray">{t('api_base_url')}</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-2xl bg-ink/[0.05] px-4 py-3 font-mono text-[13px] text-ink">{base}</code>
            <CopyButton text={base} />
          </div>

          <div className="mt-3 flex items-start gap-2">
            <pre className="min-w-0 flex-1 overflow-x-auto rounded-2xl bg-[#14151f] px-4 py-3 font-mono text-[12px] leading-relaxed text-[#e6e6f0]">{example}</pre>
            <CopyButton text={example} />
          </div>

          <ul className="mt-4 divide-y divide-ink/[0.06] overflow-hidden rounded-2xl border border-ink/[0.07]">
            {ENDPOINTS.map((e) => (
              <li key={e.m + e.path} className="px-3.5 py-3">
                <p className="flex items-center gap-2 font-mono text-[13px] text-ink">
                  <span
                    className={`w-12 shrink-0 rounded-md py-0.5 text-center text-[11px] font-bold ${e.m === 'GET' ? 'bg-sage/15 text-sage' : 'bg-rose/[0.12] text-rose'}`}
                  >
                    {e.m}
                  </span>
                  <span className="truncate">{e.path}</span>
                </p>
                <p className="mt-1 text-[14px] text-ink/80">{t(e.key)}</p>
                {e.params && <p className="mt-0.5 font-mono text-[11px] text-warm-gray">{e.params}</p>}
              </li>
            ))}
          </ul>

          <p className="mt-5 text-[15px] font-semibold text-ink">{t('api_doc_order_title')}</p>
          <p className="mt-1 text-[14px] leading-snug text-warm-gray">{t('api_doc_order_text')}</p>
          <div className="mt-2 flex items-start gap-2">
            <pre className="min-w-0 flex-1 overflow-x-auto rounded-2xl bg-[#14151f] px-4 py-3 font-mono text-[12px] leading-relaxed text-[#e6e6f0]">{ORDER_EXAMPLE}</pre>
            <CopyButton text={ORDER_EXAMPLE} />
          </div>

          <p className="mt-5 text-[15px] font-semibold text-ink">{t('api_doc_wh_title')}</p>
          <p className="mt-1 text-[14px] leading-snug text-warm-gray">{t('api_doc_wh_text')}</p>
          <pre className="mt-2 overflow-x-auto rounded-2xl bg-[#14151f] px-4 py-3 font-mono text-[12px] leading-relaxed text-[#e6e6f0]">
            {`X-Merko-Event: order.created\nX-Merko-Timestamp: 1767000000\nX-Merko-Signature: sha256=HMAC(secret, timestamp + "." + body)\n\n{ "id": "...", "event": "order.created", "data": { ... } }`}
          </pre>

          <p className="mt-4 text-[13px] leading-snug text-warm-gray">{t('api_docs_footer')}</p>
        </SectionCard>
      )}

      <Modal isOpen={newKey} onClose={() => setNewKey(false)} title={t('api_create')} size="md">
        <NewKeyForm
          warehouses={data.warehouses}
          onCreated={(k) => {
            setSecret({ kind: 'key', value: k });
            setNewKey(false);
            setTab('keys');
          }}
        />
      </Modal>
    </SettingsSectionPage>
  );
}
