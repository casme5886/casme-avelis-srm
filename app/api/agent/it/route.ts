import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import * as ai from '@/lib/support/ai-support';
import { symbolicateStack } from '@/lib/support/symbolicate';

// 🛠 Merko IT agenti (AI Agent Markazi) uchun: so'nggi xatolar (guruhlangan) va support chatdagi
// bizneslarning xabarlari — agent ulardan xato/shikoyatlarni ajratib, kodni tuzatishni taklif qiladi.
// Kalit — support agenti bilan bir xil (x-agent-token).
export const dynamic = 'force-dynamic';

const mask = (t: string) =>
  t
    .replace(/\+?\d[\d\s\-()]{8,}\d/g, '[telefon]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]');
const norm = (s: string) =>
  s
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\b\d{2,}\b/g, ':n')
    .trim();

export async function GET(req: Request) {
  if (!(await ai.checkAgentToken(req.headers.get('x-agent-token')))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const url = new URL(req.url);
  const days = Math.min(14, Math.max(1, Number(url.searchParams.get('days') ?? 3)));
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const db = createAdminClient();

  // 1) Xatolar — yo'l + xabar bo'yicha guruhlanadi
  const { data: errs } = await db.from('app_errors').select('tenant_id, path, message, stack, digest, user_agent, created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(1500);
  const groups = new Map<string, any>();
  for (const e of (errs ?? []) as any[]) {
    const path = norm(String(e.path ?? '')).slice(0, 200);
    const msg = norm(String(e.message ?? '')).slice(0, 300);
    const key = path + ' | ' + msg;
    const g = groups.get(key) ?? { key, path: e.path, message: String(e.message ?? '').slice(0, 1000), stack: String(e.stack ?? '').slice(0, 3000), server: e.user_agent === 'server', count: 0, tenants: new Set<string>(), first_at: e.created_at, last_at: e.created_at };
    g.count++;
    if (e.tenant_id) g.tenants.add(e.tenant_id);
    if (e.created_at < g.first_at) g.first_at = e.created_at;
    if (!g.stack && e.stack) g.stack = String(e.stack).slice(0, 3000);
    groups.set(key, g);
  }
  const errors = await Promise.all([...groups.values()]
    .map((g) => ({ ...g, tenants: g.tenants.size, tenant_ids: [...g.tenants].slice(0, 10) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 60)
    .map(async (g) => ({ ...g, stack: g.server ? g.stack : await symbolicateStack(g.stack).catch(() => g.stack) })));

  // 2) Bizneslarning support chatdagi xabarlari (shikoyatlar shular ichidan ajratiladi)
  const { data: msgs } = await db.from('support_messages').select('id, ticket_id, body, author_name, created_at').eq('from_merko', false).gte('created_at', since).order('created_at', { ascending: false }).limit(300);
  const ticketIds = [...new Set(((msgs ?? []) as any[]).map((m) => m.ticket_id))];
  const { data: tickets } = ticketIds.length ? await db.from('support_tickets').select('id, tenant_id').in('id', ticketIds) : { data: [] as any[] };
  const tenantIds = [...new Set(((tickets ?? []) as any[]).map((t) => t.tenant_id))];
  const { data: tn } = tenantIds.length ? await db.from('tenants').select('id, name').in('id', tenantIds) : { data: [] as any[] };
  const messages = ((msgs ?? []) as any[]).map((m) => {
    const t = ((tickets ?? []) as any[]).find((x) => x.id === m.ticket_id);
    const images: string[] = [];
    const body = mask(String(m.body ?? '').replace(ai.IMG_RE, (_x: string, u: string) => { images.push(u); return '[rasm]'; })).slice(0, 1500);
    return { id: m.id, tenant_id: t?.tenant_id ?? null, tenant_name: ((tn ?? []) as any[]).find((x) => x.id === t?.tenant_id)?.name ?? '—', body, images: images.slice(0, 3), at: m.created_at };
  });

  // Sekin SQL so'rovlar (pg_stat_statements) — agent indeks/so'rov tuzatishni taklif qiladi
  const { data: slow } = await db.rpc('agent_slow_queries' as any).then((r: any) => r, () => ({ data: null }));
  return NextResponse.json({ at: new Date().toISOString(), days, errors, messages, slow_queries: Array.isArray(slow) ? slow.slice(0, 15) : [], build: process.env.NEXT_PUBLIC_BUILD_ID ?? null });
}
