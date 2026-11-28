import { APP_MIGRATIONS } from './migrations';

/**
 * Supabase'ning postgres-meta xizmati (/pg/query, faqat service_role kaliti bilan)
 * orqali SQL bajaradi. Server ichida ishlaydi, kalit brauzerga chiqmaydi.
 */
export async function pgQuery(query: string): Promise<any[]> {
  const base = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error('Supabase URL yoki service kaliti yo\'q');
  const res = await fetch(`${base.replace(/\/$/, '')}/pg/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query }),
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`pg/query ${res.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : [];
}

let running: Promise<{ applied: string[]; pending: string[] }> | null = null;

export function runMigrations() {
  running ??= (async () => {
    await pgQuery(
      `create table if not exists public._app_migrations (id text primary key, applied_at timestamptz not null default now());
       alter table public._app_migrations enable row level security;`
    );
    const done = new Set((await pgQuery('select id from public._app_migrations')).map((r: any) => r.id));
    const applied: string[] = [];
    for (const m of APP_MIGRATIONS) {
      if (done.has(m.id)) continue;
      const safeId = m.id.replace(/'/g, "''");
      await pgQuery(`begin;\n${m.sql}\ninsert into public._app_migrations(id) values ('${safeId}');\ncommit;`);
      applied.push(m.id);
      console.log(`[migrations] qo'llandi: ${m.id}`);
    }
    await pgQuery("notify pgrst, 'reload schema'");
    return { applied, pending: [] };
  })().catch((e) => {
    running = null;
    throw e;
  });
  return running;
}
