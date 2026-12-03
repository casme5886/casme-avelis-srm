import { NextResponse } from 'next/server';
import { requireSuperAccess } from '@/lib/superadmin/guard';
import { pgQuery } from '@/lib/db/run-migrations';

export const dynamic = 'force-dynamic';

// Faqat o'qish: baza tuzilishini ko'rish (ko'p mijozli tizimga o'tishni rejalash uchun).
const QUERIES: Record<string, string> = {
  tables: `select c.relname as t, c.relrowsecurity as rls, (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as pol,
    (select string_agg(a.attname, ',' order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped and a.attname in ('branch_id','warehouse_id','tenant_id','product_id','order_id','customer_id')) as fk_cols,
    c.reltuples::bigint as rows
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1`,
  uniques: `select tc.table_name t, tc.constraint_name c, string_agg(k.column_name, ',' order by k.ordinal_position) cols, tc.constraint_type ty
    from information_schema.table_constraints tc join information_schema.key_column_usage k on k.constraint_name=tc.constraint_name and k.table_schema=tc.table_schema
    where tc.table_schema='public' and tc.constraint_type in ('UNIQUE') group by 1,2,4 order by 1`,
  uidx: `select tablename t, indexname i, indexdef d from pg_indexes where schemaname='public' and indexdef ilike '%unique%' and indexname not like '%_pkey' order by 1`,
  views: `select c.relname v, c.relkind k, coalesce(array_to_string(c.reloptions, ','), '') opts from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('v','m') order by 1`,
  definer: `select p.proname f, p.prosecdef def, pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1`,
  company: `select count(*) n from public.company_settings`,
  grants: `select table_name t, grantee, string_agg(privilege_type, ',') p from information_schema.role_table_grants where table_schema='public' and table_name in ('tenants','products','tenant_payments') group by 1,2 order by 1,2`,
  checks: `select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace='public'::regnamespace and contype='c' and conrelid::regclass::text in ('company_settings','payment_methods') `,
};

export async function GET(req: Request) {
  // Faqat asosiy bosh admin (yordamchi adminlar emas) + Telegram 2FA.
  const user = await requireSuperAccess().catch(() => null);
  if (!user || user.superPerms != null) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const which = new URL(req.url).searchParams.get('q') ?? 'tables';
  const name = new URL(req.url).searchParams.get('name') ?? '';
  const sql =
    which === 'fn'
      ? `select pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname = '${name.replace(/[^a-z0-9_]/g, '')}'`
      : which === 'view'
        ? `select pg_get_viewdef('public.${name.replace(/[^a-z0-9_]/g, '')}'::regclass, true) d`
        : which === 'policies'
          ? `select tablename t, policyname p, permissive, cmd, qual, with_check from pg_policies where schemaname='public' and tablename = '${name.replace(/[^a-z0-9_]/g, '')}'`
          : which === 'trg'
            ? `select event_object_table t, trigger_name n, action_timing w, event_manipulation e, action_statement s from information_schema.triggers where trigger_schema='public' order by 1`
            : which === 'roles'
              ? `select rolname, rolsuper, rolbypassrls from pg_roles where rolname in ('postgres','authenticated','anon','service_role','supabase_admin')`
              : QUERIES[which];
  if (!sql) return NextResponse.json({ error: 'unknown' }, { status: 400 });
  try {
    return NextResponse.json(await pgQuery(sql));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
