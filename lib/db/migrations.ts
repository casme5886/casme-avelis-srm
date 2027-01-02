/**
 * Ilova o'zi qo'llaydigan baza o'zgarishlari (har deploydan keyin, server
 * ishga tushganda avtomatik). Har biri faqat BIR MARTA bajariladi —
 * `public._app_migrations` jadvalida belgilanadi.
 *
 * QOIDA: mavjud yozuvni hech qachon o'zgartirmang — yangi o'zgarish uchun
 * ro'yxat oxiriga yangi id bilan qo'shing.
 */
export const APP_MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: '2026-11-28-01-store-plan-limit',
    sql: `
      -- Tarif: nechta do'kon ochish mumkin (har do'kon uchun to'lov olinadi)
      alter table company_settings add column if not exists plan_name text not null default 'Start';
      alter table company_settings add column if not exists max_stores integer not null default 1;

      -- Har mijozga bitta do'kon: ortiqcha "Avelis do'koni" filiali va kassasi o'chirib qo'yiladi
      -- (tarix saqlanishi uchun o'chirib tashlanmaydi, faqat nofaol qilinadi)
      update tills set is_active = false
        where branch_id in (select id from branches where name ilike 'Avelis%');
      update branches set is_active = false where name ilike 'Avelis%';
    `,
  },
  {
    id: '2026-11-28-02-module-web-orders',
    sql: `
      alter table company_settings add column if not exists module_web_orders boolean not null default false;
      -- Hozirgi (Casme & Avelis) kompaniyada sayt buyurtmalari ishlatiladi
      update company_settings set module_web_orders = true;
    `,
  },
  {
    id: '2026-11-28-03-web-orders-off',
    sql: `update company_settings set module_web_orders = false;`,
  },
  {
    id: '2026-11-28-04-branch-online-orders',
    sql: `alter table branches add column if not exists online_orders boolean not null default false;`,
  },
  {
    id: '2026-11-29-01-pos-seller-note-customer-extra',
    sql: `
      alter table customers add column if not exists birth_date date;
      alter table customers add column if not exists extra_phones text[] not null default '{}';
      alter table orders add column if not exists seller_id uuid references profiles(id);
    `,
  },
  {
    id: '2026-11-29-02-product-free-price',
    sql: `alter table products add column if not exists free_price boolean not null default false;`,
  },
  {
    id: '2026-11-29-03-multi-tenant',
    sql: String.raw`
-- ================= KO'P MIJOZLI TIZIM (multi-tenant), 1-bosqich =================
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}$'),
  name text not null,
  status text not null default 'active' check (status in ('active', 'blocked')),
  plan_name text not null default 'Start',
  max_stores integer not null default 1,
  monthly_price numeric(14,2) not null default 0,
  expires_at date,
  modules jsonb not null default '{}'::jsonb,
  domains text[] not null default '{}',
  contact_name text,
  contact_phone text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tenants enable row level security;

create table if not exists public.tenant_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  amount numeric(14,2) not null,
  months integer not null default 1,
  paid_at date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);
alter table public.tenant_payments enable row level security;

create table if not exists public.learn_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  youtube_id text not null,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.learn_videos enable row level security;
drop policy if exists learn_videos_read on public.learn_videos;
create policy learn_videos_read on public.learn_videos for select to authenticated using (true);

insert into public.tenants (slug, name, plan_name, max_stores, domains)
select 'casme', coalesce((select company_name from public.company_settings limit 1), 'Casme & Avelis'),
       coalesce((select plan_name from public.company_settings limit 1), 'Start'),
       coalesce((select max_stores from public.company_settings limit 1), 1),
       array['srm.casme.uz']
where not exists (select 1 from public.tenants where slug = 'casme');

alter table public.profiles add column if not exists tenant_id uuid;
alter table public.profiles add column if not exists is_superadmin boolean not null default false;
update public.profiles set is_superadmin = true where role = 'admin' and branch_id is null and tenant_id is null;

-- Joriy foydalanuvchining mijozi (tenant):
--  1) server (service_role) so'rovida — x-tenant-id sarlavhasidan,
--  2) app.tenant_id sozlamasidan (SQL ichida),
--  3) aks holda — tizimga kirgan xodimning profilidan.
create or replace function public.current_tenant_id() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid;
  h text;
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role' then
    h := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-tenant-id';
    if h is not null and h <> '' then return h::uuid; end if;
  end if;
  h := current_setting('app.tenant_id', true);
  if h is not null and h <> '' then return h::uuid; end if;
  select p.tenant_id into v from public.profiles p where p.id = auth.uid();
  return v;
end $$;

drop policy if exists tenants_self on public.tenants;
create policy tenants_self on public.tenants for select to authenticated using (id = public.current_tenant_id());
drop policy if exists tenant_payments_self on public.tenant_payments;
create policy tenant_payments_self on public.tenant_payments for select to authenticated using (tenant_id = public.current_tenant_id());

-- Barcha biznes jadvallariga tenant_id + qat'iy (restrictive) ajratish siyosati.
do $$
declare
  t text;
  tid uuid := (select id from public.tenants where slug = 'casme');
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('_app_migrations', 'tenants', 'tenant_payments', 'learn_videos', 'currencies', 'exchange_rates')
  loop
    execute format('alter table public.%I add column if not exists tenant_id uuid', t);
    -- Himoya trigger'lari (ombor, yopilgan davr va h.k.) to'ldirishga xalaqit bermasin.
    execute format('alter table public.%I disable trigger user', t);
    execute format('update public.%I set tenant_id = %L where tenant_id is null', t, tid);
    execute format('alter table public.%I enable trigger user', t);
    execute format('alter table public.%I alter column tenant_id set default public.current_tenant_id()', t);
    execute format('alter table public.%I alter column tenant_id set not null', t);
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_tenant_fk');
    execute format('alter table public.%I add constraint %I foreign key (tenant_id) references public.tenants(id)', t, t || '_tenant_fk');
    execute format('create index if not exists %I on public.%I (tenant_id)', 'idx_' || t || '_tenant', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists tenant_isolation on public.%I', t);
    execute format('create policy tenant_isolation on public.%I as restrictive for all to authenticated, anon using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id())', t);
  end loop;
end $$;

-- Noyob qiymatlar endi har bir mijoz ichida noyob.
do $$
declare
  r record;
  pairs text[][] := array[
    ['brands', 'UNIQUE (name)', 'name'],
    ['expense_categories', 'UNIQUE (name)', 'name'],
    ['loyalty_tiers', 'UNIQUE (name)', 'name'],
    ['gift_cards', 'UNIQUE (code)', 'code'],
    ['payment_methods', 'UNIQUE (code)', 'code'],
    ['products', 'UNIQUE (sku)', 'sku'],
    ['promotions', 'UNIQUE (code)', 'code'],
    ['external_order_map', 'UNIQUE (channel, external_order_id)', 'channel, external_order_id']
  ];
  i int;
begin
  for i in 1 .. array_length(pairs, 1) loop
    for r in
      select conname from pg_constraint
      where conrelid = ('public.' || pairs[i][1])::regclass and contype = 'u' and pg_get_constraintdef(oid) = pairs[i][2]
    loop
      execute format('alter table public.%I drop constraint %I', pairs[i][1], r.conname);
    end loop;
    execute format('create unique index if not exists %I on public.%I (tenant_id, %s)', pairs[i][1] || '_tenant_uq', pairs[i][1], pairs[i][3]);
  end loop;
end $$;

drop index if exists public.idx_orders_external_channel;
create unique index if not exists idx_orders_external_channel on public.orders (tenant_id, channel, external_order_id) where external_order_id is not null;

-- Kompaniya sozlamalari: endi har mijozga bitta qator.
do $$
declare
  r record;
begin
  for r in
    select conrelid::regclass::text as t, conname from pg_constraint
    where contype = 'p' and conrelid in ('public.company_settings'::regclass, 'public.integration_configs'::regclass, 'public.role_discount_limits'::regclass)
  loop
    execute format('alter table %s drop constraint %I', r.t, r.conname);
  end loop;
end $$;
alter table public.company_settings drop constraint if exists single_row;
create unique index if not exists company_settings_tenant_uq on public.company_settings (tenant_id);

-- Integratsiya va chegirma limitlari: mijoz ichida noyob.
alter table public.integration_configs add primary key (tenant_id, provider);
alter table public.role_discount_limits add primary key (tenant_id, role);

-- Ko'rinishlar: mijoz ustuni (server/bot filtrlashi uchun) va RLS invoker.
create or replace view public.v_low_stock with (security_invoker = true) as
select ws.product_id, ws.warehouse_id, p.sku, p.name_i18n, ws.total_quantity, ws.min_quantity, p.tenant_id
from public.warehouse_stock ws
join public.products p on p.id = ws.product_id
where ws.total_quantity <= ws.min_quantity and p.deleted_at is null;

create or replace view public.v_order_profit with (security_invoker = true) as
select o.id as order_id, o.order_number, o.channel, o.created_at,
  sum(oi.subtotal) as revenue,
  sum(oi.quantity * oi.cost_price) as cost,
  sum(oi.subtotal - oi.quantity * oi.cost_price) as profit,
  case when sum(oi.subtotal) > 0 then round(sum(oi.subtotal - oi.quantity * oi.cost_price) / sum(oi.subtotal) * 100, 2) else 0 end as margin_percent,
  o.tenant_id
from public.orders o
join public.order_items oi on oi.order_id = o.id
where o.status = 'completed'
group by o.id, o.order_number, o.channel, o.created_at, o.tenant_id;

alter view public.v_cash_flow_daily set (security_invoker = true);

-- Cron funksiyalari: faqat joriy mijoz bo'yicha.
create or replace function public.check_low_stock() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select * from v_low_stock where tenant_id = current_tenant_id() loop
    insert into notifications (type, channel, title, payload, tenant_id)
    values ('low_stock', 'dashboard', 'Kam qoldiq: ' || coalesce(r.name_i18n->>'uz', r.sku),
      jsonb_build_object('product_id', r.product_id, 'warehouse_id', r.warehouse_id,
        'total_quantity', r.total_quantity, 'min_quantity', r.min_quantity), r.tenant_id);
  end loop;
end $$;

create or replace function public.check_expiring_batches() returns void
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  for b in
    select sb.id, sb.product_id, sb.expiration_date, sb.remaining_quantity, p.name_i18n, p.sku, p.tenant_id
    from stock_batches sb join products p on p.id = sb.product_id
    where p.tenant_id = current_tenant_id() and sb.remaining_quantity > 0 and sb.expiration_date is not null
      and (sb.expiration_date - current_date) in (30, 15, 7, 1)
  loop
    insert into notifications (type, channel, title, payload, tenant_id)
    values ('expiring_batch', 'dashboard', 'Muddati tugamoqda: ' || coalesce(b.name_i18n->>'uz', b.sku),
      jsonb_build_object('batch_id', b.id, 'product_id', b.product_id,
        'expiration_date', b.expiration_date, 'remaining_quantity', b.remaining_quantity), b.tenant_id);
  end loop;
end $$;

-- Baza funksiyalari ichidagi umumiy jadval o'qishlarini mijoz bilan cheklash.
do $$
declare
  f record;
  d text;
  nd text;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
  loop
    d := pg_get_functiondef(f.oid);
    nd := regexp_replace(d, 'from role_discount_limits where role = v_role', 'from role_discount_limits where role = v_role and tenant_id = current_tenant_id()', 'g');
    nd := regexp_replace(nd, 'from loyalty_tiers(\s+)where min_spend', 'from loyalty_tiers\1where tenant_id = o.tenant_id and min_spend', 'g');
    nd := regexp_replace(nd, 'from warehouses where is_active limit 1', 'from warehouses where is_active and tenant_id = current_tenant_id() limit 1', 'g');
    nd := regexp_replace(nd, 'from promotions where code = p_promo_code', 'from promotions where tenant_id = current_tenant_id() and code = p_promo_code', 'g');
    nd := regexp_replace(nd, 'from gift_cards where code = p_code', 'from gift_cards where tenant_id = current_tenant_id() and code = p_code', 'g');
    if nd <> d then
      execute nd;
    end if;
  end loop;
end $$;

`,
  },
  {
    id: '2026-11-29-04-tenant-grants',
    sql: `
      grant select, insert, update, delete on public.tenants, public.tenant_payments, public.learn_videos to service_role;
      grant select on public.tenants, public.tenant_payments, public.learn_videos to authenticated;
      grant execute on function public.current_tenant_id() to anon, authenticated, service_role;
    `,
  },
  {
    id: '2026-11-29-05-product-variants',
    sql: `
      alter table products add column if not exists parent_id uuid references products(id);
      alter table products add column if not exists variant_attributes jsonb not null default '{}'::jsonb;
      alter table products add column if not exists variant_options jsonb not null default '[]'::jsonb;
      alter table products add column if not exists is_variant_parent boolean not null default false;
      create index if not exists idx_products_parent on products(parent_id) where parent_id is not null;
    `,
  },
  {
    id: '2026-11-29-06-customer-telegram',
    sql: `
      create table if not exists public.customer_telegram (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null references public.tenants(id) on delete cascade,
        customer_id uuid not null references public.customers(id) on delete cascade,
        chat_id bigint not null,
        username text,
        linked_at timestamptz not null default now(),
        unique (customer_id, chat_id)
      );
      create index if not exists idx_customer_telegram_chat on public.customer_telegram(chat_id);
      alter table public.customer_telegram enable row level security;
      grant select, insert, update, delete on public.customer_telegram to service_role;
    `,
  },
  {
    // Mijozning umumiy Merko profili (bot orqali bir marta to'ldiriladi,
    // barcha do'konlar uchun). Do'konchi QR kodni skanerlab mijozni o'z
    // ro'yxatiga bir zumda qo'shadi.
    id: '2026-11-29-07-tg-profiles',
    sql: `
      create table if not exists public.tg_profiles (
        chat_id bigint primary key,
        phone text,
        full_name text,
        gender text,
        birth_date date,
        username text,
        step text not null default 'phone',
        qr_token text unique,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
      create index if not exists idx_tg_profiles_phone on public.tg_profiles(phone);
      alter table public.tg_profiles enable row level security;
      grant select, insert, update, delete on public.tg_profiles to service_role;
    `,
  },
  {
    // Smena kassaga tegishli: shu kassada ochiq smena bo'lsa, istalgan
    // xodim (admin/menejer/kassir) sotuv qila oladi — sotuvda kim sotgani
    // baribir cashier_id sifatida yoziladi.
    id: '2026-11-29-08-pos-shift-any-cashier',
    sql: String.raw`
      do $$
      declare r record; def text;
      begin
        for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'create_pos_sale' loop
          def := pg_get_functiondef(r.oid);
          if position('or v_shift.cashier_id <> p_cashier_id' in def) > 0 then
            def := replace(def, ' or v_shift.cashier_id <> p_cashier_id', '');
            execute def;
          end if;
        end loop;
      end $$;
    `,
  },
  {
    id: '2026-11-29-09-tg-profiles-kb',
    sql: `alter table public.tg_profiles add column if not exists kb_v2 boolean not null default false;`,
  },
  {
    // Bonus foizi do'kon sozlamasidan + sodiqlik kartalari ("6 ta xarid —
    // sovg'a bonus"). Har do'kon (tenant) o'zi sozlaydi.
    id: '2026-11-29-10-loyalty-cards',
    sql: String.raw`
alter table public.company_settings add column if not exists bonus_enabled boolean not null default true;
alter table public.company_settings add column if not exists bonus_percent numeric(5,2) not null default 1;

create table if not exists public.loyalty_cards (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id) on delete cascade,
  name text not null,
  min_amount numeric(12,2) not null default 0 check (min_amount >= 0),
  required_count integer not null check (required_count between 2 and 100),
  reward_bonus numeric(12,2) not null default 0 check (reward_bonus >= 0),
  reward_note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_loyalty_cards_tenant on public.loyalty_cards(tenant_id);

create table if not exists public.loyalty_card_progress (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id) on delete cascade,
  card_id uuid not null references public.loyalty_cards(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  stamps integer not null default 0,
  completed integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (card_id, customer_id)
);
create index if not exists idx_loyalty_progress_customer on public.loyalty_card_progress(customer_id);

create table if not exists public.loyalty_rewards (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id) on delete cascade,
  card_id uuid not null references public.loyalty_cards(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  reward_bonus numeric(12,2) not null default 0,
  reward_note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_loyalty_rewards_order on public.loyalty_rewards(order_id);

do $$
declare t text;
begin
  foreach t in array array['loyalty_cards','loyalty_card_progress','loyalty_rewards'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists tenant_isolation on public.%I', t);
    execute format('create policy tenant_isolation on public.%I as restrictive for all to authenticated, anon using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id())', t);
    execute format('drop policy if exists tenant_read on public.%I', t);
    execute format('create policy tenant_read on public.%I for select to authenticated using (true)', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

create or replace function public.apply_order_completion_effects(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  o record;
  v_tier record;
  v_set record;
  v_card record;
  v_prog record;
  v_bonus_earned numeric(12,2) := 0;
  v_cashback     numeric(12,2) := 0;
  v_new_tier_id  uuid;
begin
  select * into o from orders where id = p_order_id;
  if o.customer_id is null then
    return;
  end if;

  select lt.* into v_tier
  from customers c
  left join loyalty_tiers lt on lt.id = c.tier_id
  where c.id = o.customer_id;

  select bonus_enabled, bonus_percent into v_set from company_settings where tenant_id = o.tenant_id limit 1;

  if coalesce(v_set.bonus_enabled, true) then
    v_bonus_earned := round(o.total_amount * coalesce(v_set.bonus_percent, 1) / 100 * coalesce(v_tier.bonus_multiplier, 1), 2);
  end if;
  v_cashback := round(o.total_amount * coalesce(v_tier.cashback_percent, 0) / 100, 2);

  if v_bonus_earned > 0 then
    update customers set bonus_balance = bonus_balance + v_bonus_earned where id = o.customer_id;
    insert into customer_bonus_history (customer_id, type, amount, order_id)
    values (o.customer_id, 'earn', v_bonus_earned, p_order_id);
  end if;

  if v_cashback > 0 then
    update customers set bonus_balance = bonus_balance + v_cashback where id = o.customer_id;
    insert into customer_bonus_history (customer_id, type, amount, order_id)
    values (o.customer_id, 'cashback', v_cashback, p_order_id);
  end if;

  -- Sodiqlik kartalari: shart summadan katta xarid — bitta "muhr".
  for v_card in
    select * from loyalty_cards
    where tenant_id = o.tenant_id and is_active and o.total_amount >= min_amount
  loop
    insert into loyalty_card_progress (tenant_id, card_id, customer_id, stamps)
    values (o.tenant_id, v_card.id, o.customer_id, 1)
    on conflict (card_id, customer_id)
    do update set stamps = loyalty_card_progress.stamps + 1, updated_at = now()
    returning * into v_prog;

    if v_prog.stamps >= v_card.required_count then
      update loyalty_card_progress set stamps = 0, completed = completed + 1, updated_at = now() where id = v_prog.id;
      insert into loyalty_rewards (tenant_id, card_id, customer_id, order_id, reward_bonus, reward_note)
      values (o.tenant_id, v_card.id, o.customer_id, p_order_id, v_card.reward_bonus, v_card.reward_note);
      if v_card.reward_bonus > 0 then
        update customers set bonus_balance = bonus_balance + v_card.reward_bonus where id = o.customer_id;
        insert into customer_bonus_history (customer_id, type, amount, order_id)
        values (o.customer_id, 'earn', v_card.reward_bonus, p_order_id);
      end if;
    end if;
  end loop;

  select id into v_new_tier_id
  from loyalty_tiers
  where tenant_id = o.tenant_id and min_spend <= (
    select coalesce(sum(total_amount), 0) from orders
    where customer_id = o.customer_id and status = 'completed'
  )
  order by min_spend desc
  limit 1;

  if v_new_tier_id is not null then
    update customers set tier_id = v_new_tier_id
    where id = o.customer_id and tier_id is distinct from v_new_tier_id;
  end if;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('orders', p_order_id, 'complete_effects',
    jsonb_build_object('bonus_earned', v_bonus_earned, 'cashback', v_cashback), o.created_by);
end;
$fn$;
    `,
  },
  {
    // BIR MARTALIK: Casme hisobini "yangidek" qilish (egasi so'rovi bilan,
    // oldin to'liq zaxira nusxa olingan 2026-11-29 12:23 UTC). Faqat
    // superadmin, sozlamalar, to'lov usullari, chegirma limitlari,
    // integratsiyalar va bonus/sodiqlik sozlamalari qoladi. Boshqa
    // mijozlar (tenant) ga tegilmaydi.
    id: '2026-11-29-11-wipe-casme',
    sql: String.raw`
do $$
declare
  tid uuid := (select id from public.tenants where slug = 'casme');
  keep_users uuid[];
  drop_users uuid[];
  t text;
  b uuid;
begin
  if tid is null then
    raise notice 'casme tenant topilmadi — o''tkazib yuborildi';
    return;
  end if;
  select array_agg(id) into keep_users from public.profiles where tenant_id = tid and is_superadmin;
  if keep_users is null then
    raise exception 'casme: superadmin topilmadi — tozalash bekor qilindi';
  end if;
  select coalesce(array_agg(id), '{}') into drop_users from public.profiles where tenant_id = tid and not (id = any(keep_users));

  set local session_replication_role = replica;

  for t in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('_app_migrations', 'tenants', 'tenant_payments', 'learn_videos', 'currencies', 'exchange_rates',
                            'company_settings', 'payment_methods', 'role_discount_limits', 'integration_configs',
                            'loyalty_tiers', 'loyalty_cards', 'expense_categories', 'profiles', 'telegram_users')
  loop
    execute format('delete from public.%I where tenant_id = %L', t, tid);
  end loop;

  delete from public.telegram_users where tenant_id = tid and not (employee_id = any(keep_users));
  delete from public.profiles where tenant_id = tid and not (id = any(keep_users));
  update public.profiles set branch_id = null, till_id = null where id = any(keep_users);

  set local session_replication_role = origin;
  delete from auth.users where id = any(drop_users);

  -- Yangi boshlang'ich do'kon, ombor va kassa
  insert into public.branches (tenant_id, name, is_active)
  values (tid, (select name from public.tenants where id = tid), true)
  returning id into b;
  insert into public.warehouses (tenant_id, name, branch_id, is_active)
  values (tid, (select name from public.tenants where id = tid), b, true);
  insert into public.tills (tenant_id, name, branch_id, is_active)
  values (tid, 'Kassa-1', b, true);

  raise notice 'casme tozalandi: % xodim o''chirildi', coalesce(array_length(drop_users, 1), 0);
end $$;
    `,
  },
  {
    // merko.uz saytidan kelgan arizalar ("Bepul sinab ko'rish").
    id: '2026-11-29-12-leads',
    sql: `
      create table if not exists public.leads (
        id uuid primary key default gen_random_uuid(),
        name text not null,
        phone text not null,
        business text,
        business_type text,
        stores text,
        plan text,
        source text,
        status text not null default 'new' check (status in ('new', 'contacted', 'won', 'lost')),
        note text,
        created_at timestamptz not null default now()
      );
      create index if not exists idx_leads_created on public.leads(created_at desc);
      alter table public.leads enable row level security;
      grant select, insert, update, delete on public.leads to service_role;
    `,
  },
  {
    // Bosh admin: sinov muddati va barcha mijozlarga e'lonlar.
    id: '2026-11-29-13-trial-announcements',
    sql: `
      alter table public.tenants add column if not exists is_trial boolean not null default false;

      create table if not exists public.announcements (
        id uuid primary key default gen_random_uuid(),
        title text not null,
        body text,
        level text not null default 'info' check (level in ('info', 'success', 'warning')),
        link_url text,
        link_text text,
        ends_at date,
        is_active boolean not null default true,
        created_at timestamptz not null default now()
      );
      alter table public.announcements enable row level security;
      drop policy if exists announcements_read on public.announcements;
      create policy announcements_read on public.announcements for select to authenticated using (is_active);
      grant select on public.announcements to authenticated;
      grant select, insert, update, delete on public.announcements to service_role;
    `,
  },
  {
    // BIR MARTALIK (egasi so'rovi, zaxira 2026-11-29 12:56 UTC): "Casme & Avelis"
    // biznesi butunlay o'chiriladi, bosh admin hisobi "Merko Demo" ga o'tkaziladi.
    id: '2026-11-29-14-drop-casme-tenant',
    sql: String.raw`
do $$
declare
  cid uuid := (select id from public.tenants where slug = 'casme');
  did uuid := (select id from public.tenants where slug = 'demo');
  keep uuid[];
  t text;
begin
  if cid is null then return; end if;
  if did is null then raise exception 'demo biznesi topilmadi — bekor qilindi'; end if;
  select array_agg(id) into keep from public.profiles where tenant_id = cid and is_superadmin;
  if keep is null then raise exception 'casme: superadmin topilmadi — bekor qilindi'; end if;

  set local session_replication_role = replica;

  -- Bosh admin va uning Telegram bog'lanishi Demo'ga o'tadi
  update public.profiles set tenant_id = did, branch_id = null, till_id = null where id = any(keep);
  update public.telegram_users set tenant_id = did where tenant_id = cid and employee_id = any(keep);

  for t in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'tenants'
  loop
    execute format('delete from public.%I where tenant_id = %L', t, cid);
  end loop;
  delete from public.tenants where id = cid;
end $$;
    `,
  },
  {
    // Saytdan o'zi ro'yxatdan o'tish: Telegram orqali raqam tasdiqlanadi.
    id: '2026-11-29-15-signups',
    sql: `
      create table if not exists public.signups (
        id uuid primary key default gen_random_uuid(),
        token text not null unique,
        name text not null,
        phone text not null,
        business text not null,
        business_type text,
        plan text,
        chat_id bigint,
        status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
        tenant_id uuid,
        error text,
        created_at timestamptz not null default now()
      );
      create index if not exists idx_signups_chat on public.signups(chat_id) where status = 'pending';
      alter table public.signups enable row level security;
      grant select, insert, update, delete on public.signups to service_role;
    `,
  },
  {
    // Sodiqlik kartalari — tarif moduli o'chiq bo'lsa hisoblanmaydi.
    id: '2026-11-29-16-loyalty-cards-module',
    sql: String.raw`
      do $$
      declare def text;
      begin
        def := pg_get_functiondef('public.apply_order_completion_effects(uuid)'::regprocedure);
        if position('modules->>''loyalty_cards''' in def) = 0 then
          def := replace(def,
            'where tenant_id = o.tenant_id and is_active and o.total_amount >= min_amount',
            'where tenant_id = o.tenant_id and is_active and o.total_amount >= min_amount and coalesce((select (t.modules->>''loyalty_cards'')::boolean from tenants t where t.id = o.tenant_id), true)');
          execute def;
        end if;
      end $$;
    `,
  },
  {
    id: '2026-11-29-17-billing-period',
    sql: `alter table public.tenants add column if not exists billing_period text not null default 'monthly' check (billing_period in ('monthly', 'yearly'));`,
  },
  {
    // Arizalar — kichik CRM: keyingi qo'ng'iroq sanasi, rad etish sababi, izohlar tarixi.
    id: '2026-11-29-18-leads-crm',
    sql: `
      alter table public.leads add column if not exists next_call_at date;
      alter table public.leads add column if not exists lost_reason text;
      alter table public.leads add column if not exists updated_at timestamptz not null default now();
      create table if not exists public.lead_notes (
        id uuid primary key default gen_random_uuid(),
        lead_id uuid not null references public.leads(id) on delete cascade,
        text text not null,
        kind text not null default 'note' check (kind in ('note', 'status', 'call')),
        author text,
        created_at timestamptz not null default now()
      );
      create index if not exists idx_lead_notes_lead on public.lead_notes(lead_id, created_at desc);
      alter table public.lead_notes enable row level security;
      grant select, insert, update, delete on public.lead_notes to service_role;
    `,
  },
  {
    // Inventarizatsiya: sanash davomida bo'lgan sotuv/kirim ikki marta
    // hisoblanmasin. Farq endi "ochilgandagi" qoldiqdan emas, balki
    // sanalgan son + sanashdan KEYINGI harakatlar − hozirgi qoldiq bo'yicha.
    id: '2026-11-29-19-inventory-count-live-diff',
    sql: String.raw`
      do $$
      declare def text;
      begin
        def := pg_get_functiondef('public.close_inventory_count(uuid,uuid)'::regprocedure);
        if position('v_diff := item.counted_quantity - item.expected_quantity;' in def) > 0 then
          def := replace(def,
            'v_diff := item.counted_quantity - item.expected_quantity;',
            'v_diff := greatest(item.counted_quantity + coalesce((select sum(case when sm.type in (''kirim'',''transfer_in'') then sm.quantity else -sm.quantity end) from stock_movements sm where sm.product_id = item.product_id and sm.warehouse_id = cnt.warehouse_id and sm.created_at > coalesce(item.counted_at, now()) and sm.reason <> ''inventarizatsiya''), 0), 0)
              - coalesce((select ws.total_quantity from warehouse_stock ws where ws.product_id = item.product_id and ws.warehouse_id = cnt.warehouse_id for update), 0);');
          execute def;
        end if;
      end $$;
    `,
  },
  {
    // Ochiq API: har biznesning o'z kalitlari (faqat xesh saqlanadi).
    id: '2026-11-29-20-api-keys',
    sql: `
      create table if not exists public.api_keys (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null references public.tenants(id) on delete cascade,
        name text not null,
        prefix text not null,
        key_hash text not null unique,
        scopes text[] not null default array['read'],
        created_by uuid,
        created_at timestamptz not null default now(),
        last_used_at timestamptz,
        revoked_at timestamptz
      );
      create index if not exists idx_api_keys_tenant on public.api_keys(tenant_id);
      alter table public.api_keys enable row level security;
      grant select, insert, update, delete on public.api_keys to service_role;
    `,
  },
  {
    // API: 'api' sotuv kanali (alohida migratsiya — enum qiymati shu tranzaksiyada ishlatilmaydi).
    id: '2026-11-29-21-order-channel-api',
    sql: `alter type public.order_channel add value if not exists 'api';`,
  },
  {
    // API kengaytmasi: kalit cheklovlari, so'rovlar jurnali, webhooklar,
    // tashqi buyurtma raqami — har biznes uchun alohida.
    id: '2026-11-29-22-api-advanced',
    sql: String.raw`
      alter table public.api_keys add column if not exists resources text[];
      alter table public.api_keys add column if not exists warehouse_ids uuid[];
      alter table public.api_keys add column if not exists expires_at timestamptz;
      alter table public.api_keys add column if not exists allowed_ips text[];

      create table if not exists public.api_request_logs (
        id bigserial primary key,
        tenant_id uuid not null references public.tenants(id) on delete cascade,
        key_id uuid references public.api_keys(id) on delete cascade,
        method text not null,
        path text not null,
        status int not null,
        ms int not null default 0,
        ip text,
        error text,
        created_at timestamptz not null default now()
      );
      create index if not exists idx_api_logs_key on public.api_request_logs(key_id, created_at desc);
      create index if not exists idx_api_logs_created on public.api_request_logs(created_at);
      alter table public.api_request_logs enable row level security;
      grant select, insert, update, delete on public.api_request_logs to service_role;
      grant usage, select on sequence public.api_request_logs_id_seq to service_role;

      create table if not exists public.webhook_endpoints (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null references public.tenants(id) on delete cascade,
        url text not null,
        secret text not null,
        events text[] not null,
        is_active boolean not null default true,
        failure_streak int not null default 0,
        last_status int,
        last_error text,
        last_sent_at timestamptz,
        created_at timestamptz not null default now()
      );
      create index if not exists idx_webhook_endpoints_tenant on public.webhook_endpoints(tenant_id);
      alter table public.webhook_endpoints enable row level security;
      grant select, insert, update, delete on public.webhook_endpoints to service_role;

      create table if not exists public.webhook_deliveries (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null references public.tenants(id) on delete cascade,
        endpoint_id uuid not null references public.webhook_endpoints(id) on delete cascade,
        event text not null,
        ref jsonb not null default '{}'::jsonb,
        dedupe_key text,
        status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
        attempts int not null default 0,
        next_attempt_at timestamptz not null default now(),
        response_status int,
        error text,
        created_at timestamptz not null default now(),
        sent_at timestamptz
      );
      create index if not exists idx_webhook_deliveries_pending on public.webhook_deliveries(next_attempt_at) where status = 'pending';
      create index if not exists idx_webhook_deliveries_endpoint on public.webhook_deliveries(endpoint_id, created_at desc);
      create index if not exists idx_webhook_deliveries_dedupe on public.webhook_deliveries(endpoint_id, dedupe_key) where status = 'pending';
      alter table public.webhook_deliveries enable row level security;
      grant select, insert, update, delete on public.webhook_deliveries to service_role;

      create or replace function public.enqueue_webhook(p_tenant uuid, p_event text, p_ref jsonb, p_dedupe text)
      returns void language plpgsql security definer set search_path = public as $f$
      begin
        if p_tenant is null then return; end if;
        insert into webhook_deliveries (tenant_id, endpoint_id, event, ref, dedupe_key)
        select e.tenant_id, e.id, p_event, p_ref, p_dedupe
        from webhook_endpoints e
        where e.tenant_id = p_tenant and e.is_active and p_event = any(e.events)
          and (p_dedupe is null or not exists (
            select 1 from webhook_deliveries d
            where d.endpoint_id = e.id and d.dedupe_key = p_dedupe and d.status = 'pending' and d.attempts = 0));
      end $f$;

      create or replace function public.trg_webhook_orders() returns trigger
      language plpgsql security definer set search_path = public as $f$
      begin
        if tg_op = 'INSERT' then
          perform enqueue_webhook(new.tenant_id, 'order.created', jsonb_build_object('order_id', new.id), null);
        elsif new.status is distinct from old.status or new.payment_status is distinct from old.payment_status then
          perform enqueue_webhook(new.tenant_id, 'order.updated', jsonb_build_object('order_id', new.id), 'o:' || new.id);
        end if;
        return null;
      end $f$;
      drop trigger if exists trg_webhook_orders on public.orders;
      create trigger trg_webhook_orders after insert or update on public.orders
        for each row execute function public.trg_webhook_orders();

      create or replace function public.trg_webhook_stock() returns trigger
      language plpgsql security definer set search_path = public as $f$
      begin
        if tg_op = 'INSERT' or new.total_quantity is distinct from old.total_quantity or new.reserved_quantity is distinct from old.reserved_quantity then
          perform enqueue_webhook(new.tenant_id, 'stock.changed',
            jsonb_build_object('product_id', new.product_id, 'warehouse_id', new.warehouse_id),
            's:' || new.product_id || ':' || new.warehouse_id);
        end if;
        return null;
      end $f$;
      drop trigger if exists trg_webhook_stock on public.warehouse_stock;
      create trigger trg_webhook_stock after insert or update on public.warehouse_stock
        for each row execute function public.trg_webhook_stock();

      create or replace function public.trg_webhook_products() returns trigger
      language plpgsql security definer set search_path = public as $f$
      begin
        if tg_op = 'INSERT'
          or new.sale_price is distinct from old.sale_price or new.wholesale_price is distinct from old.wholesale_price
          or new.name_i18n is distinct from old.name_i18n or new.is_active is distinct from old.is_active
          or new.sku is distinct from old.sku or new.barcode is distinct from old.barcode
          or new.deleted_at is distinct from old.deleted_at or new.image_url is distinct from old.image_url then
          perform enqueue_webhook(new.tenant_id, 'product.updated', jsonb_build_object('product_id', new.id), 'p:' || new.id);
        end if;
        return null;
      end $f$;
      drop trigger if exists trg_webhook_products on public.products;
      create trigger trg_webhook_products after insert or update on public.products
        for each row execute function public.trg_webhook_products();

      -- Tashqi buyurtma raqami endi har biznes ichida noyob (oldin butun tizimda edi).
      do $$
      declare c text;
      begin
        for c in select conname from pg_constraint where conrelid = 'public.external_order_map'::regclass and contype = 'u' loop
          execute format('alter table public.external_order_map drop constraint %I', c);
        end loop;
      end $$;
      create unique index if not exists uq_external_order_map_tenant on public.external_order_map(tenant_id, channel, external_order_id);

      -- create_order_core: tashqi raqam bo'yicha takrorni faqat o'z biznesi ichida qidiradi;
      -- API buyurtmasida ombor tanlash (payload.warehouse_id).
      do $$
      declare def text; r record;
      begin
        for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'create_order_core' loop
        def := pg_get_functiondef(r.oid);
        def := replace(def,
          'where channel = p_channel and external_order_id = p_external_order_id;',
          'where channel = p_channel and external_order_id = p_external_order_id and tenant_id = current_tenant_id();');
        def := replace(def,
          'select id into v_warehouse_id from warehouses where is_active and tenant_id = current_tenant_id() limit 1;',
          'select id into v_warehouse_id from warehouses where is_active and tenant_id = current_tenant_id() and (p_raw_webhook_payload->>''warehouse_id'' is null or id = (p_raw_webhook_payload->>''warehouse_id'')::uuid) order by created_at limit 1;');
        execute def;
        end loop;
      end $$;
    `,
  },
  {
    // BIR MARTALIK (egasi so'rovi, zaxira 2026-11-29 18:14 UTC): merko.uz'ga o'tishdan oldin
    // toza boshlash — "avelis" biznesi butunlay o'chadi, "Merko Demo" bo'shatiladi
    // (bosh admin hisobi va bo'sh do'kon/ombor/kassa qoladi), admin paneldagi
    // arizalar, to'lovlar va e'lonlar ham tozalanadi.
    id: '2026-11-29-23-fresh-start',
    sql: String.raw`
do $$
declare
  did uuid := (select id from public.tenants where slug = 'demo');
  keep uuid[];
  drop_users uuid[];
  t text;
  b uuid;
  r record;
begin
  if did is null then raise exception 'demo biznesi topilmadi — bekor qilindi'; end if;
  select array_agg(id) into keep from public.profiles where is_superadmin;
  if keep is null then raise exception 'superadmin topilmadi — bekor qilindi'; end if;

  -- Bosh admin(lar) Demo'da bo'lishi shart
  update public.profiles set tenant_id = did where id = any(keep) and tenant_id is distinct from did;

  select coalesce(array_agg(id), '{}') into drop_users from public.profiles where not (id = any(keep));

  set local session_replication_role = replica;

  -- 1) Demo'dan boshqa barcha bizneslar butunlay
  for r in select id from public.tenants where id <> did loop
    for t in
      select c.relname from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'tenants'
    loop
      execute format('delete from public.%I where tenant_id = %L', t, r.id);
    end loop;
    delete from public.tenants where id = r.id;
  end loop;

  -- 2) Demo ichidagi ma'lumotlar (sozlamalar qoladi)
  for t in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('_app_migrations', 'tenants', 'learn_videos', 'currencies', 'exchange_rates',
                            'company_settings', 'payment_methods', 'role_discount_limits', 'integration_configs',
                            'loyalty_tiers', 'expense_categories', 'profiles', 'telegram_users')
  loop
    execute format('delete from public.%I where tenant_id = %L', t, did);
  end loop;
  delete from public.telegram_users where tenant_id = did and not (employee_id = any(keep));
  delete from public.profiles where not (id = any(keep));
  update public.profiles set branch_id = null, till_id = null where id = any(keep);

  -- 3) Admin paneli ma'lumotlari
  if to_regclass('public.lead_notes') is not null then execute 'delete from public.lead_notes'; end if;
  delete from public.leads;
  delete from public.announcements;
  if to_regclass('public.signups') is not null then execute 'delete from public.signups'; end if;
  if to_regclass('public.tenant_payments') is not null then execute 'delete from public.tenant_payments'; end if;

  set local session_replication_role = origin;
  delete from auth.users where id = any(drop_users);

  -- 4) Demo uchun bo'sh boshlang'ich do'kon, ombor va kassa
  insert into public.branches (tenant_id, name, is_active)
  values (did, (select name from public.tenants where id = did), true)
  returning id into b;
  insert into public.warehouses (tenant_id, name, branch_id, is_active)
  values (did, (select name from public.tenants where id = did), b, true);
  insert into public.tills (tenant_id, name, branch_id, is_active)
  values (did, 'Kassa-1', b, true);

  raise notice 'toza boshlash: % xodim o''chirildi', coalesce(array_length(drop_users, 1), 0);
end $$;
    `,
  },
  {
    // BIR MARTALIK (egasi so'rovi): "Merko Demo" biznesi olib tashlanadi. Bosh admin
    // profili bazada biror biznesga bog'langan bo'lishi shart, shuning uchun u yashirin
    // tizim hisobiga ("system") aylantiriladi: do'kon/ombor/kassa va barcha
    // ma'lumotlari o'chadi, mijozlar ro'yxati va hisobotlarda ko'rinmaydi.
    id: '2026-11-29-24-demo-to-system',
    sql: String.raw`
do $$
declare
  did uuid := (select id from public.tenants where slug = 'demo');
  t text;
begin
  if did is null then return; end if;
  set local session_replication_role = replica;
  for t in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('_app_migrations', 'tenants', 'learn_videos', 'currencies', 'exchange_rates',
                            'company_settings', 'payment_methods', 'role_discount_limits', 'integration_configs',
                            'loyalty_tiers', 'expense_categories', 'profiles', 'telegram_users')
  loop
    execute format('delete from public.%I where tenant_id = %L', t, did);
  end loop;
  update public.profiles set branch_id = null, till_id = null where tenant_id = did;
  set local session_replication_role = origin;
  update public.tenants
    set slug = 'system', name = 'Merko (tizim)', domains = '{}', contact_name = null, contact_phone = null, note = 'Bosh admin uchun yashirin tizim hisobi'
    where id = did;
end $$;
    `,
  },
  {
    // Telefon-kirish uchun ichki (sintetik) email domeni yangi nomga o'tadi:
    // tel998...@ichki.avelis-srm.local → tel998...@ichki.merko.local
    // (kod bilan bir vaqtda: lib/utils/phone-auth.ts).
    id: '2026-11-30-01-auth-email-domain',
    sql: String.raw`
      update auth.users
        set email = replace(email, '@ichki.avelis-srm.local', '@ichki.merko.local')
        where email like '%@ichki.avelis-srm.local';
      update auth.identities
        set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(replace(identity_data->>'email', '@ichki.avelis-srm.local', '@ichki.merko.local'))),
            provider_id = case when provider_id like '%@ichki.avelis-srm.local' then replace(provider_id, '@ichki.avelis-srm.local', '@ichki.merko.local') else provider_id end
        where identity_data->>'email' like '%@ichki.avelis-srm.local';
    `,
  },
  {
    // Demo SRM: faqat bosh admin admin paneldan kiradigan namunaviy biznes.
    id: '2026-11-30-02-demo-tenant',
    sql: String.raw`
      alter table public.tenants add column if not exists is_demo boolean not null default false;

      -- Biznesning barcha ma'lumotini va o'zini o'chirish (faqat server / service_role).
      create or replace function public.wipe_tenant(p_tenant uuid) returns void
      language plpgsql security definer set search_path = public as $f$
      declare t text;
      begin
        if p_tenant is null then return; end if;
        if exists (select 1 from profiles where tenant_id = p_tenant and is_superadmin) then
          raise exception 'Bosh admin hozir shu biznesda — avval admin panelga qayting';
        end if;
        set local session_replication_role = replica;
        for t in
          select c.relname from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
          join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
          where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'tenants'
        loop
          execute format('delete from public.%I where tenant_id = %L', t, p_tenant);
        end loop;
        delete from tenants where id = p_tenant;
      end $f$;
      revoke all on function public.wipe_tenant(uuid) from public, anon, authenticated;
      grant execute on function public.wipe_tenant(uuid) to service_role;
    `,
  },
  {
    // Xodim ruxsatlari: kassada ulgurji savdo va tan narxni ko'rish.
    // Erkin narx yangi mahsulotlarda sukut bo'yicha YOQIQ.
    id: '2026-12-03-01-staff-perms-free-price',
    sql: String.raw`
      alter table public.profiles add column if not exists can_wholesale boolean not null default false;
      alter table public.profiles add column if not exists can_see_cost boolean not null default false;
      alter table public.products alter column free_price set default true;
    `,
  },
  {
    // Sotuvni tahrirlash (Billz'dagidek): izoh va to'lov usullari.
    // To'lovlar yig'indisi o'zgarmaydi — faqat qaysi usulda to'langani.
    id: '2026-12-03-02-edit-sale',
    sql: String.raw`
      create or replace function public.edit_sale(p_order uuid, p_comment text, p_payments jsonb)
      returns void language plpgsql security definer set search_path = public as $f$
      declare
        v_role text; v_tenant uuid; v_old numeric; v_new numeric;
        v_paid_at timestamptz; v_recv uuid; r jsonb;
      begin
        select role::text, tenant_id into v_role, v_tenant from profiles where id = auth.uid() and is_active;
        if v_role is null or v_role not in ('admin', 'menejer') then
          raise exception 'Sotuvni tahrirlashga ruxsat yo''q';
        end if;
        if not exists (select 1 from orders where id = p_order and tenant_id = v_tenant) then
          raise exception 'Sotuv topilmadi';
        end if;

        update orders set comment = nullif(btrim(coalesce(p_comment, '')), ''), updated_at = now()
         where id = p_order and coalesce(comment, '') is distinct from coalesce(nullif(btrim(coalesce(p_comment, '')), ''), '');

        if p_payments is not null then
          select coalesce(sum(amount), 0), min(paid_at) into v_old, v_paid_at from payments where order_id = p_order;
          select received_by into v_recv from payments where order_id = p_order order by paid_at limit 1;
          select coalesce(sum((x->>'amount')::numeric), 0) into v_new from jsonb_array_elements(p_payments) x;
          if abs(v_new - v_old) > 0.009 then
            raise exception 'To''lovlar yig''indisi % bo''lishi kerak', v_old;
          end if;
          delete from payments where order_id = p_order;
          for r in select * from jsonb_array_elements(p_payments) loop
            if coalesce((r->>'amount')::numeric, 0) > 0 then
              insert into payments(order_id, amount, payment_type, paid_at, received_by, tenant_id)
              values (p_order, (r->>'amount')::numeric, r->>'type', coalesce(v_paid_at, now()), v_recv, v_tenant);
            end if;
          end loop;
        end if;
      end $f$;
      revoke all on function public.edit_sale(uuid, text, jsonb) from public, anon;
      grant execute on function public.edit_sale(uuid, text, jsonb) to authenticated;
    `,
  },
  {
    // Billz'dan ko'chirish: qaysi yozuv Billz'dagi qaysi yozuvdan kelganini eslab qolamiz
    // (qayta ishga tushirilsa takrorlanmaydi, variantlar ota mahsulotga bog'lanadi).
    id: '2026-12-03-03-billz-import',
    sql: String.raw`
      alter table public.products add column if not exists billz_id text;
      alter table public.customers add column if not exists billz_id text;
      create unique index if not exists products_tenant_billz_id on public.products(tenant_id, billz_id) where billz_id is not null;
      create unique index if not exists customers_tenant_billz_id on public.customers(tenant_id, billz_id) where billz_id is not null;
    `,
  },
  {
    // Sotuvni tahrirlash — barcha xodimlarga ochiq, har bir o'zgarish tarixga yoziladi.
    id: '2026-12-03-04-sale-edit-history',
    sql: String.raw`
      create table if not exists public.sale_edits (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
        order_id uuid not null references public.orders(id) on delete cascade,
        edited_by uuid references public.profiles(id),
        editor_name text,
        changes jsonb not null default '{}'::jsonb,
        created_at timestamptz not null default now()
      );
      create index if not exists sale_edits_order on public.sale_edits(order_id, created_at desc);
      alter table public.sale_edits enable row level security;
      drop policy if exists sale_edits_select on public.sale_edits;
      create policy sale_edits_select on public.sale_edits for select to authenticated
        using (tenant_id = public.current_tenant_id());
      drop policy if exists sale_edits_tenant on public.sale_edits;
      create policy sale_edits_tenant on public.sale_edits as restrictive for all to authenticated
        using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
      grant select on public.sale_edits to authenticated;

      create or replace function public.edit_sale(p_order uuid, p_comment text, p_payments jsonb)
      returns void language plpgsql security definer set search_path = public as $f$
      declare
        v_role text; v_tenant uuid; v_name text; v_old numeric; v_new numeric;
        v_paid_at timestamptz; v_recv uuid; r jsonb;
        v_old_comment text; v_new_comment text; v_old_pay jsonb; v_changes jsonb := '{}'::jsonb;
      begin
        select role::text, tenant_id, full_name into v_role, v_tenant, v_name
          from profiles where id = auth.uid() and is_active;
        if v_role is null then raise exception 'Ruxsat yo''q'; end if;
        select comment into v_old_comment from orders where id = p_order and tenant_id = v_tenant;
        if not found then raise exception 'Sotuv topilmadi'; end if;

        v_new_comment := nullif(btrim(coalesce(p_comment, '')), '');
        if coalesce(v_old_comment, '') is distinct from coalesce(v_new_comment, '') then
          update orders set comment = v_new_comment, updated_at = now() where id = p_order;
          v_changes := v_changes || jsonb_build_object('comment', jsonb_build_object('old', v_old_comment, 'new', v_new_comment));
        end if;

        if p_payments is not null then
          select coalesce(sum(amount), 0), min(paid_at),
                 coalesce(jsonb_agg(jsonb_build_object('type', payment_type, 'amount', amount) order by paid_at), '[]'::jsonb)
            into v_old, v_paid_at, v_old_pay
            from payments where order_id = p_order;
          select received_by into v_recv from payments where order_id = p_order order by paid_at limit 1;
          select coalesce(sum((x->>'amount')::numeric), 0) into v_new from jsonb_array_elements(p_payments) x;
          if abs(v_new - v_old) > 0.009 then
            raise exception 'To''lovlar yig''indisi % bo''lishi kerak', v_old;
          end if;
          delete from payments where order_id = p_order;
          for r in select * from jsonb_array_elements(p_payments) loop
            if coalesce((r->>'amount')::numeric, 0) > 0 then
              insert into payments(order_id, amount, payment_type, paid_at, received_by, tenant_id)
              values (p_order, (r->>'amount')::numeric, r->>'type', coalesce(v_paid_at, now()), v_recv, v_tenant);
            end if;
          end loop;
          v_changes := v_changes || jsonb_build_object('payments', jsonb_build_object('old', v_old_pay, 'new', p_payments));
        end if;

        if v_changes <> '{}'::jsonb then
          insert into sale_edits(tenant_id, order_id, edited_by, editor_name, changes)
          values (v_tenant, p_order, auth.uid(), v_name, v_changes);
        end if;
      end $f$;
      revoke all on function public.edit_sale(uuid, text, jsonb) from public, anon;
      grant execute on function public.edit_sale(uuid, text, jsonb) to authenticated;
    `,
  },
  {
    // Do'kon sahifasi (chekdagi QR → Linktree'ga o'xshash sahifa): ijtimoiy tarmoq havolalari.
    id: '2026-12-03-05-store-links',
    sql: String.raw`
      alter table public.company_settings add column if not exists store_links jsonb not null default '[]'::jsonb;
      alter table public.company_settings add column if not exists store_bio text;
    `,
  },
  {
    // Merko do'konlari katalogi (mijoz mini-ilovasida): ish vaqti, xarita, ko'rinish.
    id: '2026-12-03-06-public-store-catalog',
    sql: String.raw`
      alter table public.company_settings add column if not exists working_hours text;
      alter table public.company_settings add column if not exists map_url text;
      alter table public.company_settings add column if not exists catalog_public boolean not null default true;

      create or replace function public.public_store_catalog(p_tenant uuid, p_q text, p_limit int, p_offset int)
      returns table(id uuid, name text, price numeric, qty numeric, image text, category text)
      language sql stable security definer set search_path = public as $f$
        select p.id,
               coalesce(nullif(p.name_i18n->>'uz', ''), p.name_i18n->>'ru', ''),
               p.sale_price,
               s.qty,
               (select coalesce(pi.path_thumb_medium, pi.path_thumb_small, pi.storage_path)
                  from product_images pi
                 where pi.product_id = p.id and pi.deleted_at is null
                 order by pi.is_cover desc, pi.display_order limit 1),
               c.name
          from products p
          join (select ws.product_id, sum(ws.total_quantity - coalesce(ws.reserved_quantity, 0)) as qty
                  from warehouse_stock ws where ws.tenant_id = p_tenant group by ws.product_id) s on s.product_id = p.id
          left join categories c on c.id = p.category_id
         where p.tenant_id = p_tenant
           and p.deleted_at is null
           and coalesce(p.is_active, true)
           and not coalesce(p.is_variant_parent, false)
           and s.qty > 0
           and (coalesce(p_q, '') = '' or coalesce(p.name_i18n->>'uz', '') ilike '%' || p_q || '%')
         order by 2
         limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
      $f$;
      revoke all on function public.public_store_catalog(uuid, text, int, int) from public, anon, authenticated;
      grant execute on function public.public_store_catalog(uuid, text, int, int) to service_role;
    `,
  },
  {
    // Mahsulotni onlayn do'kondan (Merko katalogi va do'kon sahifasi) yashirish.
    id: '2026-12-03-07-online-hidden',
    sql: String.raw`
      alter table public.products add column if not exists online_hidden boolean not null default false;

      create or replace function public.public_store_catalog(p_tenant uuid, p_q text, p_limit int, p_offset int)
      returns table(id uuid, name text, price numeric, qty numeric, image text, category text)
      language sql stable security definer set search_path = public as $f$
        select p.id,
               coalesce(nullif(p.name_i18n->>'uz', ''), p.name_i18n->>'ru', ''),
               p.sale_price,
               s.qty,
               (select coalesce(pi.path_thumb_medium, pi.path_thumb_small, pi.storage_path)
                  from product_images pi
                 where pi.product_id = p.id and pi.deleted_at is null
                 order by pi.is_cover desc, pi.display_order limit 1),
               c.name
          from products p
          join (select ws.product_id, sum(ws.total_quantity - coalesce(ws.reserved_quantity, 0)) as qty
                  from warehouse_stock ws where ws.tenant_id = p_tenant group by ws.product_id) s on s.product_id = p.id
          left join categories c on c.id = p.category_id
         where p.tenant_id = p_tenant
           and p.deleted_at is null
           and coalesce(p.is_active, true)
           and not coalesce(p.is_variant_parent, false)
           and not p.online_hidden
           and s.qty > 0
           and (coalesce(p_q, '') = '' or coalesce(p.name_i18n->>'uz', '') ilike '%' || p_q || '%')
         order by 2
         limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
      $f$;
      revoke all on function public.public_store_catalog(uuid, text, int, int) from public, anon, authenticated;
      grant execute on function public.public_store_catalog(uuid, text, int, int) to service_role;
    `,
  },
  {
    id: '2026-12-03-08-store-geo',
    sql: String.raw`
      alter table public.company_settings add column if not exists geo_lat double precision;
      alter table public.company_settings add column if not exists geo_lng double precision;
    `,
  },
  {
    id: '2026-12-03-09-working-schedule',
    sql: String.raw`alter table public.company_settings add column if not exists working_schedule jsonb;`,
  },
  {
    id: '2026-12-03-10-store-page-enabled',
    sql: String.raw`alter table public.company_settings add column if not exists store_page_enabled boolean not null default true;`,
  },
  {
    id: '2026-12-03-11-tg-last-msgs',
    sql: String.raw`alter table public.tg_profiles add column if not exists last_msg_ids bigint[];`,
  },
  {
    id: '2026-12-03-12-tg-lang',
    sql: String.raw`alter table public.tg_profiles add column if not exists lang text;`,
  },
  {
    id: '2026-12-03-13-store-category',
    sql: String.raw`alter table public.company_settings add column if not exists store_category text;`,
  },
  {
    id: '2026-12-03-14-billing',
    sql: String.raw`
alter table public.tenants add column if not exists grace_days integer not null default 7;
alter table public.tenant_payments add column if not exists promo_code text;
alter table public.tenant_payments add column if not exists discount numeric(14,2) not null default 0;
alter table public.tenant_payments add column if not exists receipt_no serial;
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  percent integer not null default 0 check (percent between 0 and 100),
  bonus_months integer not null default 0 check (bonus_months between 0 and 24),
  max_uses integer,
  used integer not null default 0,
  expires_at date,
  note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.promo_codes enable row level security;
grant select, insert, update, delete on public.promo_codes to service_role;
create table if not exists public.billing_reminders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sent_at timestamptz not null default now(),
  channel text not null default 'telegram'
);
alter table public.billing_reminders enable row level security;
grant select, insert, update, delete on public.billing_reminders to service_role;
`,
  },
  {
    id: '2026-12-03-15-support',
    sql: String.raw`
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  created_by uuid,
  author_name text,
  subject text not null,
  status text not null default 'new' check (status in ('new', 'open', 'resolved')),
  last_from text not null default 'tenant',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  from_merko boolean not null default false,
  author_name text,
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.app_errors (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid,
  user_id uuid,
  path text,
  message text,
  digest text,
  stack text,
  user_agent text,
  created_at timestamptz not null default now()
);
create table if not exists public.superadmin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_name text,
  tenant_id uuid,
  action text not null,
  details text,
  created_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
alter table public.app_errors enable row level security;
alter table public.superadmin_audit enable row level security;
grant select, insert, update, delete on public.support_tickets, public.support_messages, public.app_errors, public.superadmin_audit to service_role;
create index if not exists support_tickets_tenant_idx on public.support_tickets (tenant_id, updated_at desc);
create index if not exists app_errors_created_idx on public.app_errors (created_at desc);
`,
  },
  {
    id: '2026-12-03-16-catalog-moderation',
    sql: String.raw`
alter table public.tenants add column if not exists catalog_banned boolean not null default false;
alter table public.products add column if not exists moderation_hidden boolean not null default false;
create or replace function public.public_store_catalog(p_tenant uuid, p_q text, p_limit int, p_offset int)
      returns table(id uuid, name text, price numeric, qty numeric, image text, category text)
      language sql stable security definer set search_path = public as $f$
        select p.id,
               coalesce(nullif(p.name_i18n->>'uz', ''), p.name_i18n->>'ru', ''),
               p.sale_price,
               s.qty,
               (select coalesce(pi.path_thumb_medium, pi.path_thumb_small, pi.storage_path)
                  from product_images pi
                 where pi.product_id = p.id and pi.deleted_at is null
                 order by pi.is_cover desc, pi.display_order limit 1),
               c.name
          from products p
          join (select ws.product_id, sum(ws.total_quantity - coalesce(ws.reserved_quantity, 0)) as qty
                  from warehouse_stock ws where ws.tenant_id = p_tenant group by ws.product_id) s on s.product_id = p.id
          left join categories c on c.id = p.category_id
         where p.tenant_id = p_tenant
           and p.deleted_at is null
           and coalesce(p.is_active, true)
           and not coalesce(p.is_variant_parent, false)
           and not p.online_hidden
           and not coalesce(p.moderation_hidden, false)
           and s.qty > 0
           and (coalesce(p_q, '') = '' or coalesce(p.name_i18n->>'uz', '') ilike '%' || p_q || '%')
         order by 2
         limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
      $f$;
      revoke all on function public.public_store_catalog(uuid, text, int, int) from public, anon, authenticated;
      grant execute on function public.public_store_catalog(uuid, text, int, int) to service_role;
`,
  },
  {
    id: '2026-12-03-17-marketing',
    sql: String.raw`
alter table public.tenants add column if not exists referred_by uuid references public.tenants(id) on delete set null;
alter table public.tenants add column if not exists referral_rewarded boolean not null default false;
alter table public.leads add column if not exists ref text;
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;
grant select, insert, update, delete on public.platform_settings to service_role;
create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  audience text not null,
  recipients integer not null default 0,
  sent integer not null default 0,
  created_by text,
  created_at timestamptz not null default now()
);
alter table public.broadcasts enable row level security;
grant select, insert, update, delete on public.broadcasts to service_role;
`,
  },
  {
    id: '2026-12-03-18-super-security',
    sql: String.raw`
alter table public.profiles add column if not exists super_perms jsonb;
create table if not exists public.superadmin_otp (
  user_id uuid primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.superadmin_otp enable row level security;
grant select, insert, update, delete on public.superadmin_otp to service_role;
`,
  },
  {
    // Biznesni "yangidek" qilish: ma'lumotlar o'chadi, sozlamalar, do'kon/ombor/kassa
    // tuzilmasi, adminlar va obuna qoladi. Faqat bosh admin paneli (service_role) chaqiradi.
    id: '2026-12-03-19-reset-tenant',
    sql: String.raw`
create or replace function public.reset_tenant_data(p_tenant uuid)
returns uuid[]
language plpgsql security definer set search_path = public as $f$
declare
  t text;
  drop_users uuid[];
begin
  if p_tenant is null or not exists (select 1 from public.tenants where id = p_tenant and slug <> 'system') then
    raise exception 'biznes topilmadi';
  end if;
  select coalesce(array_agg(id), '{}') into drop_users
    from public.profiles where tenant_id = p_tenant and role <> 'admin' and not coalesce(is_superadmin, false);

  set local session_replication_role = replica;
  for t in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('_app_migrations', 'tenants', 'tenant_payments', 'learn_videos', 'currencies', 'exchange_rates',
                            'company_settings', 'payment_methods', 'role_discount_limits', 'integration_configs',
                            'loyalty_tiers', 'loyalty_cards', 'expense_categories', 'api_keys', 'webhook_endpoints',
                            'branches', 'warehouses', 'tills', 'profiles', 'telegram_users',
                            'support_tickets', 'app_errors', 'superadmin_audit', 'billing_reminders')
  loop
    execute format('delete from public.%I where tenant_id = %L', t, p_tenant);
  end loop;
  delete from public.telegram_users where employee_id = any(drop_users);
  delete from public.profiles where id = any(drop_users);
  set local session_replication_role = origin;
  delete from auth.users where id = any(drop_users);
  return drop_users;
end
$f$;
revoke all on function public.reset_tenant_data(uuid) from public, anon, authenticated;
grant execute on function public.reset_tenant_data(uuid) to service_role;
`,
  },
  {
    // BIR MARTALIK (egasi so'rovi, 2026-12-03): "Avelis" biznesini yangidek qilish.
    // Faqat nomi aynan "Avelis" bo'lgan BITTA biznes topilsa bajariladi, aks holda o'tkazib yuboriladi.
    id: '2026-12-03-20-reset-avelis',
    sql: String.raw`
do $$
declare
  ids uuid[];
begin
  select coalesce(array_agg(id), '{}') into ids
    from public.tenants where lower(trim(name)) = 'avelis' and slug <> 'system' and not coalesce(is_demo, false);
  if array_length(ids, 1) is distinct from 1 then
    raise notice 'Avelis: % ta mos biznes — tozalash o''tkazib yuborildi', coalesce(array_length(ids, 1), 0);
    return;
  end if;
  perform public.reset_tenant_data(ids[1]);
  insert into public.superadmin_audit (actor_name, tenant_id, action, details)
  values ('Tizim (egasi so''rovi)', ids[1], 'Biznes ma''lumotlarini tozaladi', 'Avelis');
end $$;
`,
  },
  {
    // Onlayn do'kon / Mini App qidiruvi: qisqartirib yozish ("med jel c") — har bir so'z
    // nom, SKU yoki shtrix-kodning istalgan joyida uchrasa topiladi.
    id: '2026-12-03-21-store-search-tokens',
    sql: String.raw`
do $$
declare
  def text;
  old_clause text := $q$coalesce(p.name_i18n->>'uz', '') ilike '%' || p_q || '%'$q$;
  new_clause text := $q$not exists (select 1 from unnest(regexp_split_to_array(lower(trim(p_q)), '\s+')) as tk(w) where tk.w <> '' and strpos(lower(coalesce(p.name_i18n->>'uz', '') || ' ' || coalesce(p.sku, '') || ' ' || coalesce(p.barcode, '')), tk.w) = 0)$q$;
begin
  select pg_get_functiondef('public.public_store_catalog(uuid, text, int, int)'::regprocedure) into def;
  if position(old_clause in def) = 0 then
    raise notice 'public_store_catalog: qidiruv sharti topilmadi — o''tkazib yuborildi';
    return;
  end if;
  execute replace(def, old_clause, new_clause);
  revoke all on function public.public_store_catalog(uuid, text, int, int) from public, anon, authenticated;
  grant execute on function public.public_store_catalog(uuid, text, int, int) to service_role;
end $$;
`,
  },
  {
    // Ilovalar → MarketHub: bir martalik ulash kodi (10 daqiqa). Kod almashtirilganda API kalit yaratiladi.
    id: '2026-12-04-01-integration-connect',
    sql: String.raw`
create table if not exists public.integration_connect_codes (
  code_hash text primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  app text not null,
  created_by uuid,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.integration_connect_codes enable row level security;
grant select, insert, update, delete on public.integration_connect_codes to service_role;
`,
  },
  {
    // Profil: foydalanuvchi rasmi (R2 manzili)
    id: '2026-12-04-02-profile-avatar',
    sql: String.raw`
alter table public.profiles add column if not exists avatar_url text;
`,
  },
  {
    // E'lonlar: texnik ishlar ogohlantirishi (aniq sana-vaqt oralig'i)
    id: '2026-12-05-01-announcement-maintenance',
    sql: String.raw`
alter table public.announcements add column if not exists kind text not null default 'general';
alter table public.announcements add column if not exists starts_at timestamptz;
alter table public.announcements add column if not exists until_at timestamptz;
`,
  },
  {
    // Bir mahsulotga bir nechta shtrix-kod
    id: '2026-12-10-01-product-extra-barcodes',
    sql: String.raw`
alter table public.products add column if not exists extra_barcodes text[] not null default '{}';
create index if not exists products_extra_barcodes_gin on public.products using gin (extra_barcodes);
`,
  },
  {
    // Tushum = chekdagi haqiqiy summa (umumiy chegirma ayirilgan), mahsulot narxlari yig'indisi emas
    id: '2026-12-10-02-order-profit-after-discount',
    sql: String.raw`
create or replace view public.v_order_profit with (security_invoker = true) as
select o.id as order_id, o.order_number, o.channel, o.created_at,
  max(o.total_amount) as revenue,
  sum(oi.quantity * oi.cost_price) as cost,
  max(o.total_amount) - sum(oi.quantity * oi.cost_price) as profit,
  case when max(o.total_amount) > 0 then round((max(o.total_amount) - sum(oi.quantity * oi.cost_price)) / max(o.total_amount) * 100, 2) else 0 end as margin_percent,
  o.tenant_id
from public.orders o
join public.order_items oi on oi.order_id = o.id
where o.status = 'completed'
group by o.id, o.order_number, o.channel, o.created_at, o.tenant_id;
`,
  },
  {
    // Rasmni o'chirish/almashtirish ishlamas edi: tozalash navbatiga yozuvchi trigger RLS'ga urilardi
    id: '2026-12-10-03-image-cleanup-trigger-definer',
    sql: String.raw`
create or replace function public.queue_image_for_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_paths text[];
begin
  if new.deleted_at is not null and old.deleted_at is null then
    v_paths := array(select distinct x from unnest(array[old.storage_path, old.path_thumb_small, old.path_thumb_medium, old.path_thumb_large]) x where x is not null);
    begin
      insert into public.storage_cleanup_queue (storage_paths, reason, tenant_id)
      values (v_paths, 'image_deleted', old.tenant_id);
    exception when others then
      -- navbat ixtiyoriy: rasmni o'chirishga xalaqit bermasin
      null;
    end;
  end if;
  return new;
end;
$$;
`,
  },
  {
    // "Tranzaksiyani o'chirish" (Billz'dagidek): yakunlangan sotuvni butunlay bekor qilish —
    // qoldiq omborga qaytadi, to'lovlar, bonus va qarz qaytariladi, sotuv hisobotlardan chiqadi.
    id: '2026-12-10-04-void-sale',
    sql: String.raw`
create or replace function public.void_sale(p_order_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  o record;
  it record;
  b record;
  v_bonus_delta numeric(12,2) := 0;
begin
  perform require_role(v_uid, array['admin']::user_role[]);

  select * into o from orders where id = p_order_id and tenant_id = current_tenant_id() for update;
  if o is null then
    raise exception 'Sotuv topilmadi';
  end if;
  if o.status = 'cancelled' then
    raise exception 'Bu sotuv allaqachon o''chirilgan';
  end if;
  if o.status <> 'completed' then
    raise exception 'Faqat yakunlangan sotuvni o''chirish mumkin';
  end if;
  if exists (select 1 from returns where order_id = p_order_id) then
    raise exception 'Bu sotuvdan qaytarish qilingan — o''chirib bo''lmaydi';
  end if;

  -- 1) Mahsulotlar omborga qaytadi (sotuvdagi tannarx bilan)
  for it in select * from order_items where order_id = p_order_id and quantity > 0 loop
    perform receive_stock_batch(
      p_product_id      => it.product_id,
      p_warehouse_id    => o.warehouse_id,
      p_quantity        => it.quantity,
      p_cost_price      => coalesce(it.cost_price, 0),
      p_created_by      => v_uid,
      p_movement_reason => 'qaytarish'
    );
  end loop;

  -- 2) Bonuslar: berilgani olinadi, ishlatilgani qaytariladi
  if o.customer_id is not null then
    for b in select * from customer_bonus_history where order_id = p_order_id loop
      if b.type::text in ('earn', 'cashback') then
        v_bonus_delta := v_bonus_delta - abs(b.amount);
      else
        v_bonus_delta := v_bonus_delta + abs(b.amount);
      end if;
    end loop;
    if v_bonus_delta <> 0 then
      update customers set bonus_balance = greatest(0, coalesce(bonus_balance, 0) + v_bonus_delta) where id = o.customer_id;
    end if;
    delete from customer_bonus_history where order_id = p_order_id;
    begin
      delete from loyalty_rewards where order_id = p_order_id;
    exception when others then null;
    end;
  end if;

  -- 3) Nasiya (qarz) bekor qilinadi
  begin
    delete from debts where order_id = p_order_id;
  exception when others then
    update debts set status = 'closed' where order_id = p_order_id;
  end;

  -- 4) To'lovlar olib tashlanadi (smena kassasi ham to'g'ri hisoblansin)
  delete from payments where order_id = p_order_id;

  -- 5) Sotuv bekor qilingan deb belgilanadi
  insert into order_status_history (order_id, old_status, new_status, changed_by)
  values (p_order_id, o.status, 'cancelled', v_uid);
  update orders set status = 'cancelled' where id = p_order_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('orders', p_order_id, 'void_sale',
    jsonb_build_object('order_number', o.order_number, 'total', o.total_amount, 'reason', p_reason), v_uid);
end;
$$;

grant execute on function public.void_sale(uuid, text) to authenticated;
`,
  },
  {
    // Sotuv vaqtidagi asl (katalog) narx — chekda har bir mahsulot chegirmasini ko'rsatish uchun
    id: '2026-12-10-05-order-items-list-price',
    sql: String.raw`
alter table public.order_items add column if not exists list_price numeric(12,2);
create or replace function public.order_items_fill_list_price()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.list_price is null then
    select sale_price into new.list_price from products where id = new.product_id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_order_items_list_price on public.order_items;
create trigger trg_order_items_list_price before insert on public.order_items
  for each row execute function public.order_items_fill_list_price();
`,
  },
  {
    // Smenani ochish/yopish — faqat bosh admin ruxsat bergan xodimlar
    id: '2026-12-10-06-can-manage-shift',
    sql: `alter table public.profiles add column if not exists can_manage_shift boolean not null default false;`,
  },
  {
    // Telegram bot orqali mijoz buyurtmalari (savat → kartaga o'tkazma + chek → do'kon tasdiqlaydi)
    id: '2026-12-10-07-shop-orders',
    sql: String.raw`
alter table public.company_settings add column if not exists shop_orders_enabled boolean not null default false;
alter table public.company_settings add column if not exists shop_card text;
alter table public.company_settings add column if not exists shop_card_name text;
alter table public.company_settings add column if not exists shop_pickup boolean not null default true;
alter table public.company_settings add column if not exists shop_delivery boolean not null default false;
alter table public.company_settings add column if not exists shop_delivery_fee numeric(12,2) not null default 0;
alter table public.company_settings add column if not exists shop_delivery_note text;
create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  number integer not null,
  chat_id bigint not null,
  customer_id uuid,
  customer_name text,
  phone text,
  items jsonb not null,
  subtotal numeric(12,2) not null,
  delivery_fee numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  method text not null check (method in ('pickup', 'delivery')),
  address text,
  comment text,
  receipt_path text,
  status text not null default 'new' check (status in ('new', 'accepted', 'ready', 'shipped', 'done', 'cancelled')),
  order_id uuid,
  cancel_reason text,
  staff_msgs jsonb not null default '[]'::jsonb,
  handled_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, number)
);
create index if not exists shop_orders_chat_idx on public.shop_orders (chat_id, created_at desc);
create index if not exists shop_orders_tenant_idx on public.shop_orders (tenant_id, created_at desc);
alter table public.shop_orders enable row level security;
grant select, insert, update, delete on public.shop_orders to service_role;
`,
  },
  {
    // Bot buyurtmalari: naqd/karta, mijoz tasdiqlagan joylashuv, taksi havolasi
    id: '2026-12-10-08-shop-orders-delivery',
    sql: String.raw`
alter table public.shop_orders add column if not exists pay_method text not null default 'card';
alter table public.shop_orders add column if not exists lat numeric(9,6);
alter table public.shop_orders add column if not exists lng numeric(9,6);
alter table public.shop_orders add column if not exists taxi_url text;
alter table public.company_settings add column if not exists shop_pay_cash boolean not null default true;
alter table public.company_settings add column if not exists shop_pay_card boolean not null default true;
`,
  },
  {
    // Onlayn sotuvi o'chirilgan mahsulotlar endi yashirilmaydi — «faqat do'konda» bo'lib ko'rinadi
    id: '2026-12-10-09-catalog-offline-only',
    sql: String.raw`
drop function if exists public.public_store_catalog(uuid, text, int, int);
create function public.public_store_catalog(p_tenant uuid, p_q text, p_limit int, p_offset int)
returns table(id uuid, name text, price numeric, qty numeric, image text, category text, offline boolean)
language sql stable security definer set search_path = public as $f$
  select p.id,
         coalesce(nullif(p.name_i18n->>'uz', ''), p.name_i18n->>'ru', ''),
         p.sale_price,
         s.qty,
         (select coalesce(pi.path_thumb_medium, pi.path_thumb_small, pi.storage_path)
            from product_images pi
           where pi.product_id = p.id and pi.deleted_at is null
           order by pi.is_cover desc, pi.display_order limit 1),
         c.name,
         coalesce(p.online_hidden, false)
    from products p
    join (select ws.product_id, sum(ws.total_quantity - coalesce(ws.reserved_quantity, 0)) as qty
            from warehouse_stock ws where ws.tenant_id = p_tenant group by ws.product_id) s on s.product_id = p.id
    left join categories c on c.id = p.category_id
   where p.tenant_id = p_tenant
     and p.deleted_at is null
     and coalesce(p.is_active, true)
     and not coalesce(p.is_variant_parent, false)
     and not coalesce(p.moderation_hidden, false)
     and s.qty > 0
     and (coalesce(p_q, '') = '' or coalesce(p.name_i18n->>'uz', '') ilike '%' || p_q || '%')
   order by 2
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$f$;
revoke all on function public.public_store_catalog(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.public_store_catalog(uuid, text, int, int) to service_role;
`,
  },
  {
    // Yetkazish narxi masofaga qarab: boshlang'ich km, har km narxi, eng uzoq masofa
    id: '2026-12-11-01-shop-delivery-distance',
    sql: String.raw`
alter table public.company_settings add column if not exists shop_delivery_base_km numeric(6,1) not null default 0;
alter table public.company_settings add column if not exists shop_delivery_per_km numeric(12,2) not null default 0;
alter table public.company_settings add column if not exists shop_delivery_max_km numeric(6,1) not null default 0;
alter table public.shop_orders add column if not exists distance_km numeric(6,1);
`,
  },
  {
    // Yetkazishda taksi xizmati: karta to'lovida (odatda Yandex Go), naqdda (odatda Millennium)
    id: '2026-12-11-02-shop-taxi-services',
    sql: String.raw`
alter table public.company_settings add column if not exists shop_taxi jsonb not null default '{"card":{"name":"Yandex Go","phone":""},"cash":{"name":"Millennium taxi","phone":""}}'::jsonb;
alter table public.shop_orders add column if not exists taxi_service text;
`,
  },
  {
    // Tuzatish: 'api' kanali (Telegram bot va MarketHub buyurtmalari) uchun buyurtma raqami yo'q edi —
    // generate_order_number «case not found» xatosini berardi. Endi: ONLINE-000001, noma'lum kanal — ORD-.
    id: '2026-12-11-03-order-number-api-channel',
    sql: String.raw`
create sequence if not exists public.api_order_seq;
create or replace function public.generate_order_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $f$
declare
  seq_val bigint;
  prefix  text;
begin
  if new.order_number is not null then
    return new;
  end if;
  case new.channel::text
    when 'casme'   then seq_val := nextval('casme_order_seq');   prefix := 'CASME';
    when 'avelis'  then seq_val := nextval('avelis_order_seq');  prefix := 'AVELIS';
    when 'offline' then seq_val := nextval('offline_order_seq'); prefix := 'POS';
    when 'api'     then seq_val := nextval('api_order_seq');     prefix := 'ONLINE';
    else                seq_val := nextval('api_order_seq');     prefix := 'ORD';
  end case;
  new.order_number := prefix || '-' || lpad(seq_val::text, 6, '0');
  return new;
end;
$f$;
`,
  },
  {
    // Mijoz mini-ilovasi: do'kon mahsulotlarini kategoriya va brend bo'yicha filtrlash
    id: '2026-12-11-04-catalog-filters',
    sql: String.raw`
drop function if exists public.public_store_catalog(uuid, text, int, int);
create or replace function public.public_store_catalog(p_tenant uuid, p_q text, p_limit int, p_offset int, p_category text default null, p_brand text default null)
returns table(id uuid, name text, price numeric, qty numeric, image text, category text, offline boolean, brand text)
language sql stable security definer set search_path = public as $f$
  select p.id,
         coalesce(nullif(p.name_i18n->>'uz', ''), p.name_i18n->>'ru', ''),
         p.sale_price,
         s.qty,
         (select coalesce(pi.path_thumb_medium, pi.path_thumb_small, pi.storage_path)
            from product_images pi
           where pi.product_id = p.id and pi.deleted_at is null
           order by pi.is_cover desc, pi.display_order limit 1),
         c.name,
         coalesce(p.online_hidden, false),
         b.name
    from products p
    join (select ws.product_id, sum(ws.total_quantity - coalesce(ws.reserved_quantity, 0)) as qty
            from warehouse_stock ws where ws.tenant_id = p_tenant group by ws.product_id) s on s.product_id = p.id
    left join categories c on c.id = p.category_id
    left join brands b on b.id = p.brand_id
   where p.tenant_id = p_tenant
     and p.deleted_at is null
     and coalesce(p.is_active, true)
     and not coalesce(p.is_variant_parent, false)
     and not coalesce(p.moderation_hidden, false)
     and s.qty > 0
     and (coalesce(p_q, '') = '' or coalesce(p.name_i18n->>'uz', '') ilike '%' || p_q || '%')
     and (p_category is null or c.name = p_category)
     and (p_brand is null or b.name = p_brand)
   order by 2
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$f$;
revoke all on function public.public_store_catalog(uuid, text, int, int, text, text) from public, anon, authenticated;
grant execute on function public.public_store_catalog(uuid, text, int, int, text, text) to service_role;

create or replace function public.public_store_facets(p_tenant uuid)
returns table(kind text, name text, n bigint)
language sql stable security definer set search_path = public as $f$
  with vis as (
    select p.category_id, p.brand_id
      from products p
      join (select ws.product_id, sum(ws.total_quantity - coalesce(ws.reserved_quantity, 0)) as qty
              from warehouse_stock ws where ws.tenant_id = p_tenant group by ws.product_id) s on s.product_id = p.id
     where p.tenant_id = p_tenant and p.deleted_at is null and coalesce(p.is_active, true)
       and not coalesce(p.is_variant_parent, false) and not coalesce(p.moderation_hidden, false) and s.qty > 0
  )
  select 'category', c.name, count(*) from vis join categories c on c.id = vis.category_id group by c.name
  union all
  select 'brand', b.name, count(*) from vis join brands b on b.id = vis.brand_id group by b.name
  order by 1, 3 desc, 2;
$f$;
revoke all on function public.public_store_facets(uuid) from public, anon, authenticated;
grant execute on function public.public_store_facets(uuid) to service_role;
`,
  },
  {
    // Bot buyurtmasi: mijozning qo'shimcha telefon raqami
    id: '2026-12-11-05-shop-orders-extra-phone',
    sql: String.raw`
alter table public.shop_orders add column if not exists extra_phone text;
`,
  },
  {
    // Bot buyurtmasi bekor qilingach mijoz QR sahifasini yangilash vaqti
    id: '2026-12-11-06-shop-orders-home-refresh',
    sql: String.raw`
alter table public.shop_orders add column if not exists home_refresh_at timestamptz;
create index if not exists shop_orders_home_refresh_idx on public.shop_orders (home_refresh_at) where home_refresh_at is not null;
`,
  },
  {
    // Bot buyurtmasi: bir nechta chek surati (uy serveridagi yopiq omborda)
    id: '2026-12-11-07-shop-orders-receipts',
    sql: String.raw`
alter table public.shop_orders add column if not exists receipt_paths text[];
`,
  },
  {
    id: '2026-12-11-08-shop-orders-status-log',
    sql: String.raw`
alter table public.shop_orders add column if not exists status_log jsonb not null default '{}'::jsonb;
`,
  },
  {
    id: '2026-12-11-09-shop-orders-post',
    sql: String.raw`
alter table public.shop_orders drop constraint if exists shop_orders_method_check;
alter table public.shop_orders add constraint shop_orders_method_check check (method in ('pickup', 'delivery', 'post'));
alter table public.shop_orders add column if not exists region text;
alter table public.shop_orders add column if not exists district text;
alter table public.shop_orders add column if not exists post_track text;
alter table public.company_settings add column if not exists shop_post boolean not null default false;
alter table public.company_settings add column if not exists shop_post_services text[] not null default '{}';
alter table public.company_settings add column if not exists shop_post_fee numeric not null default 0;
alter table public.company_settings add column if not exists shop_post_cod boolean not null default false;
`,
  },
  {
    id: '2026-12-11-10-shop-post-origin',
    sql: String.raw`
alter table public.company_settings add column if not exists shop_post_from_region text;
alter table public.company_settings add column if not exists shop_post_from_district text;
alter table public.company_settings add column if not exists shop_post_item_grams integer not null default 150;
`,
  },
  {
    id: '2026-12-11-11-shop-orders-post-door',
    sql: String.raw`
alter table public.shop_orders add column if not exists post_door boolean not null default false;
`,
  },
  {
    id: '2026-12-11-12-shop-orders-taxi-fee',
    sql: String.raw`
alter table public.shop_orders add column if not exists taxi_fee numeric;
-- Yetkazishga berishda kiritilgan taksi narxi buyurtma summasiga qo'shilib ketgan edi:
-- do'kon yetkazish narxini belgilamagan («taksi narxida») bo'lsa, u taksi narxi — alohida
update public.shop_orders o set taxi_fee = o.delivery_fee, delivery_fee = 0, total = o.subtotal
  from public.company_settings c
 where c.tenant_id = o.tenant_id and o.method = 'delivery' and o.delivery_fee > 0 and o.taxi_fee is null
   and coalesce(c.shop_delivery_fee, 0) = 0 and coalesce(c.shop_delivery_per_km, 0) = 0;
`,
  },
  {
    id: '2026-12-11-13-shop-post-manual-days',
    sql: String.raw`
alter table public.company_settings add column if not exists shop_post_manual_days text;
`,
  },
  {
    id: '2026-12-11-14-shop-bts-api',
    sql: String.raw`
alter table public.company_settings add column if not exists bts_login text;
alter table public.company_settings add column if not exists bts_password_enc text;
alter table public.company_settings add column if not exists bts_server text;
`,
  },
  {
    id: '2026-12-11-15-fix-process-return-roles',
    sql: String.raw`
-- BUG: qaytarish kassir/menejerda ishlamas edi — process_return ichidagi receive_stock_batch()
-- faqat admin/omborchiga ruxsat beradi. Endi qoldiq to'g'ridan-to'g'ri shu funksiyada qaytariladi.
-- Shuningdek: tannarx yo'q (NULL) bo'lsa 0 olinadi, pul qaytarish to'langan summadan oshmaydi.
CREATE OR REPLACE FUNCTION public.process_return(p_order_item_id uuid, p_quantity numeric, p_reason text, p_is_resellable boolean, p_refund_amount numeric DEFAULT 0, p_refund_payment_type text DEFAULT 'naqd', p_processed_by uuid DEFAULT NULL::uuid, p_serial_number text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  oi record;
  o record;
  v_already_returned numeric(12,2);
  v_return_id uuid;
  v_batch_id uuid;
  v_refund numeric(12,2);
  v_refund_id uuid;
begin
  perform require_role(p_processed_by, array['admin', 'menejer', 'kassir', 'operator']::user_role[]);

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Qaytariladigan miqdor musbat bo''lishi kerak';
  end if;

  select * into oi from order_items where id = p_order_item_id for update;
  if oi is null then
    raise exception 'Order item topilmadi: %', p_order_item_id;
  end if;

  select * into o from orders where id = oi.order_id for update;

  select coalesce(sum(quantity), 0) into v_already_returned
    from returns where order_item_id = p_order_item_id;

  if v_already_returned + p_quantity > oi.quantity then
    raise exception
      'Qaytarilayotgan miqdor sotilgan miqdordan oshib ketdi. Sotilgan: %, oldin qaytarilgan: %, hozir: %',
      oi.quantity, v_already_returned, p_quantity;
  end if;

  insert into returns (
    tenant_id, order_id, order_item_id, product_id, warehouse_id, quantity,
    reason, is_resellable, refund_amount, channel, processed_by
  ) values (
    o.tenant_id, o.id, p_order_item_id, oi.product_id, o.warehouse_id, p_quantity,
    p_reason, p_is_resellable, greatest(coalesce(p_refund_amount, 0), 0), o.channel, p_processed_by
  )
  returning id into v_return_id;

  -- Qoldiqqa qaytarish (yangi partiya, sotilgandagi tannarx bilan)
  insert into stock_batches (tenant_id, product_id, warehouse_id, cost_price, initial_quantity, remaining_quantity, created_by)
  values (o.tenant_id, oi.product_id, o.warehouse_id, greatest(coalesce(oi.cost_price, 0), 0), p_quantity, p_quantity, p_processed_by)
  returning id into v_batch_id;

  insert into stock_movements (tenant_id, product_id, warehouse_id, batch_id, type, reason, quantity, related_order_id, created_by)
  values (o.tenant_id, oi.product_id, o.warehouse_id, v_batch_id, 'kirim', 'qaytarish', p_quantity, o.id, p_processed_by);

  if not p_is_resellable then
    update stock_batches set remaining_quantity = remaining_quantity - p_quantity where id = v_batch_id;
    insert into stock_movements (tenant_id, product_id, warehouse_id, batch_id, type, reason, quantity, related_order_id, created_by)
    values (o.tenant_id, oi.product_id, o.warehouse_id, v_batch_id, 'chiqim', 'brak', p_quantity, o.id, p_processed_by);
  end if;

  perform recalculate_warehouse_stock(oi.product_id, o.warehouse_id);

  if p_serial_number is not null then
    update product_serials
      set status = 'returned', order_item_id = null
      where serial_number = p_serial_number and product_id = oi.product_id;
  end if;

  -- Pul qaytarish: to'langan summadan oshmaydi
  v_refund := least(greatest(coalesce(p_refund_amount, 0), 0), greatest(coalesce(o.paid_amount, 0), 0));
  if v_refund > 0 then
    insert into refunds (tenant_id, order_id, amount, payment_type, reason, processed_by)
    values (o.tenant_id, o.id, v_refund, p_refund_payment_type, 'Qaytarish: ' || coalesce(p_reason, ''), p_processed_by)
    returning id into v_refund_id;
    update orders set paid_amount = paid_amount - v_refund where id = o.id;
    insert into audit_logs (table_name, record_id, action, new_data, user_id)
    values ('refunds', v_refund_id, 'insert', jsonb_build_object('order_id', o.id, 'amount', v_refund, 'reason', p_reason), p_processed_by);
  end if;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('returns', v_return_id, 'insert',
    jsonb_build_object('order_item_id', p_order_item_id, 'quantity', p_quantity, 'resellable', p_is_resellable),
    p_processed_by);

  return v_return_id;
end;
$function$;
`,
  },
  {
    id: '2026-12-11-16-drop-old-process-return-overload',
    sql: String.raw`
-- Eski (payment_type enum) variant yangi (text) variant bilan to'qnashib,
-- «Could not choose the best candidate function» xatosini berardi — eskisini o'chiramiz.
drop function if exists public.process_return(uuid, numeric, text, boolean, numeric, public.payment_type, uuid, text);
drop function if exists public.process_refund(uuid, numeric, public.payment_type, text, uuid);
`,
  },
  {
    id: '2026-12-11-16-drop-old-return-overloads',
    sql: String.raw`
-- BUG: process_return'ning ikki nusxasi qolgan edi (eski — payment_type enum, yangi — text),
-- shu sababli baza qaysi birini chaqirishni bilmay «Could not choose the best candidate function» deb rad etardi.
drop function if exists public.process_return(uuid, numeric, text, boolean, numeric, public.payment_type, uuid, text);
drop function if exists public.process_refund(uuid, numeric, public.payment_type, text, uuid);
`,
  },
  {
    id: '2026-12-12-01-products-original',
    sql: String.raw`
-- «Original» belgisi: hozircha faqat Avelis do'koni uchun yoqiladi (boshqa do'konlarda ko'rinmaydi)
alter table public.products add column if not exists is_original boolean not null default false;
alter table public.company_settings add column if not exists feature_original boolean not null default false;
update public.company_settings c set feature_original = true
  from public.tenants t
 where t.id = c.tenant_id
   and (t.name ilike '%avelis%' or t.slug ilike '%avelis%' or c.company_name ilike '%avelis%')
   and t.slug is distinct from 'casme';
`,
  },
  {
    id: '2026-12-15-01-archive-orphan-variants',
    sql: String.raw`
-- BUG: variantli mahsulot arxivlanganda uning variantlari arxivlanmay qolardi va kassada
-- «Chexol — 1 ta variant» kabi chiqib turardi. Arxivdagi ota mahsulotning variantlarini ham arxivlaymiz.
update public.products c
   set deleted_at = p.deleted_at, is_active = false
  from public.products p
 where c.parent_id = p.id
   and p.deleted_at is not null
   and c.deleted_at is null;
`,
  },
  {
    id: '2026-12-20-01-speed-indexes',
    sql: String.raw`
-- ⚡ Tezlik: eng ko'p ishlatiladigan so'rovlar uchun indekslar (ma'lumot o'zgarmaydi).
-- Bosh sahifa / hisobotlar: do'kon bo'yicha sana oralig'idagi buyurtmalar
create index if not exists idx_orders_tenant_created on public.orders (tenant_id, created_at desc);
-- Ombor tarixi: do'kon bo'yicha oxirgi harakatlar
create index if not exists idx_movements_tenant_created on public.stock_movements (tenant_id, created_at desc);
-- Mahsulotlar ro'yxati: do'kon bo'yicha faol mahsulotlar
create index if not exists idx_products_tenant_active on public.products (tenant_id, updated_at desc) where deleted_at is null;

-- ⚡ Eng katta yutuq: do'konlarni ajratish siyosati har bir QATOR uchun current_tenant_id() ni
-- (har safar profiles jadvaliga borib) qayta hisoblardi. «(select ...)» ichiga olinsa, Postgres uni
-- so'rov boshida BIR MARTA hisoblaydi (Supabase'ning rasmiy tavsiyasi). Xavfsizlik qoidasi aynan o'sha.
do $$
declare t text;
begin
  for t in select tablename from pg_policies where schemaname = 'public' and policyname = 'tenant_isolation'
  loop
    execute format('drop policy if exists tenant_isolation on public.%I', t);
    execute format('create policy tenant_isolation on public.%I as restrictive for all to authenticated, anon using (tenant_id = (select public.current_tenant_id())) with check (tenant_id = (select public.current_tenant_id()))', t);
  end loop;
end $$;
`,
  },
  {
    id: '2026-12-20-02-support-ai-log',
    sql: String.raw`
-- 🛟 AI yordamchi savollari jurnali: ko'p so'raladigan savollar va Merko support agenti statistikasi uchun.
create table if not exists public.support_ai_log (
  id bigserial primary key,
  tenant_id uuid,
  user_id uuid,
  role text,
  question text not null,
  answer text,
  escalated boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_support_ai_log_created on public.support_ai_log (created_at desc);
alter table public.support_ai_log enable row level security;
grant select, insert, update, delete on public.support_ai_log to service_role;
grant usage, select on sequence public.support_ai_log_id_seq to service_role;
`,
  },
  {
    id: '2026-12-21-01-support-ai-rating',
    sql: String.raw`
-- 👍/👎: biznes AI javobini baholaydi (AI hal qilish sifati statistikasi uchun).
alter table public.support_messages add column if not exists ai_rating smallint check (ai_rating in (-1, 1));
create index if not exists idx_support_messages_created on public.support_messages (created_at desc);
`,
  },
  {
    id: '2026-12-21-02-support-ai-proposals',
    sql: String.raw`
-- 🤖 AI yordamchi tayyorlagan kirim / narx ro'yxatlari — foydalanuvchi tasdiqlaguncha bajarilmaydi.
create table if not exists public.support_ai_proposals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('receive', 'price')),
  items jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed', 'cancelled', 'replaced')),
  result text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists idx_support_ai_proposals_user on public.support_ai_proposals (tenant_id, user_id, created_at desc);
alter table public.support_ai_proposals enable row level security;
grant select, insert, update, delete on public.support_ai_proposals to service_role;
`,
  },
  {
    // Mahsulot sahifasidan chiqarib yuborish (brak / noto'g'ri son) — bosh admin va ruxsat berilgan xodimlar
    id: '2026-12-29-01-write-off-stock',
    sql: String.raw`
alter table public.profiles add column if not exists can_write_off boolean not null default false;

create or replace function public.write_off_stock(
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity numeric,
  p_kind text,
  p_note text default null
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  p record;
  v_count int;
  v_cost numeric(12,2);
  v_reason movement_reason;
  v_note text;
begin
  select * into p from profiles where id = v_uid and is_active;
  if p is null then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if not (coalesce(p.is_superadmin, false) or p.can_write_off or (p.role = 'admin' and p.branch_id is null)) then
    if p.role = 'admin' and p.branch_id is not null then
      select count(*) into v_count from branches where is_active and tenant_id = current_tenant_id();
      if v_count > 1 then
        raise exception 'Chiqarib yuborish huquqingiz yo''q — bosh administratorga murojaat qiling';
      end if;
    else
      raise exception 'Chiqarib yuborish huquqingiz yo''q — bosh administratorga murojaat qiling';
    end if;
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Son 0 dan katta bo''lsin';
  end if;
  if not exists (select 1 from products where id = p_product_id and tenant_id = current_tenant_id()) then
    raise exception 'Mahsulot topilmadi';
  end if;
  if not exists (select 1 from warehouses where id = p_warehouse_id and tenant_id = current_tenant_id()) then
    raise exception 'Ombor topilmadi';
  end if;

  v_reason := case when p_kind = 'brak' then 'brak'::movement_reason else 'boshqa'::movement_reason end;
  v_note := case p_kind when 'brak' then 'Brak' when 'wrong' then 'Noto''g''ri son tuzatildi' else 'Chiqarib yuborildi' end
    || coalesce(nullif(' — ' || btrim(coalesce(p_note, '')), ' — '), '');

  v_cost := consume_stock_fifo_fefo(p_product_id, p_warehouse_id, p_quantity, v_reason, null, v_uid);

  update stock_movements set note = v_note
   where product_id = p_product_id and warehouse_id = p_warehouse_id and created_by = v_uid
     and type = 'chiqim' and note is null and created_at = now();

  if p_kind = 'brak' then
    insert into defects (product_id, warehouse_id, quantity, reason, cost_loss, found_by)
    values (p_product_id, p_warehouse_id, p_quantity, coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Brak'), v_cost, v_uid);
  end if;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('stock_movements', p_product_id, 'insert',
    jsonb_build_object('write_off', true, 'kind', p_kind, 'quantity', p_quantity, 'warehouse_id', p_warehouse_id, 'cost', v_cost, 'note', p_note),
    v_uid);

  return v_cost;
end;
$$;
grant execute on function public.write_off_stock(uuid, uuid, numeric, text, text) to authenticated;
`,
  },
  {
    id: '2026-12-30-01-agent-slow-queries',
    sql: String.raw`
-- 🛠 Merko IT agenti uchun: eng sekin SQL so'rovlar (pg_stat_statements). Faqat service_role chaqira oladi.
-- Kengaytma yoqilmagan bo'lsa bo'sh ro'yxat qaytaradi.
create or replace function public.agent_slow_queries()
returns table (query text, calls bigint, mean_ms numeric, total_ms numeric, rows bigint)
language plpgsql security definer set search_path = public, extensions as $$
begin
  return query execute $q$
    select left(regexp_replace(s.query, '\s+', ' ', 'g'), 400)::text, s.calls::bigint,
           round(s.mean_exec_time::numeric, 1), round(s.total_exec_time::numeric, 0), s.rows::bigint
      from extensions.pg_stat_statements s
     where s.calls >= 5 and s.query !~* '^(begin|commit|set |show |select pg_|with pgrst)'
     order by s.mean_exec_time desc limit 20 $q$;
exception when others then
  return;
end;
$$;
revoke all on function public.agent_slow_queries() from public, anon, authenticated;
grant execute on function public.agent_slow_queries() to service_role;
`,
  },
  {
    // Do'kon sahifasidagi (chekdagi QR) savat → Telegram botga o'tkazish uchun qisqa muddatli havola
    id: '2027-01-01-01-store-cart-handoffs',
    sql: String.raw`
create table if not exists public.store_cart_handoffs (
  token text primary key,
  slug text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.store_cart_handoffs enable row level security;
revoke all on public.store_cart_handoffs from anon, authenticated;
create index if not exists idx_store_cart_handoffs_created on public.store_cart_handoffs (created_at);
`,
  },
  {
    // Do'kon katalogi: eng ko'p sotilganlar tepada, onlayn sotilmaydiganlar pastroqda; qidiruv brend/SKU/shtrix-kod bo'yicha ham
    id: '2027-01-01-02-store-catalog-ranking',
    sql: String.raw`
create or replace function public.public_store_catalog(p_tenant uuid, p_q text, p_limit int, p_offset int, p_category text default null, p_brand text default null)
returns table(id uuid, name text, price numeric, qty numeric, image text, category text, offline boolean, brand text)
language sql stable security definer set search_path = public as $f$
  select p.id,
         coalesce(nullif(p.name_i18n->>'uz', ''), p.name_i18n->>'ru', ''),
         p.sale_price,
         s.qty,
         (select coalesce(pi.path_thumb_medium, pi.path_thumb_small, pi.storage_path)
            from product_images pi
           where pi.product_id = p.id and pi.deleted_at is null
           order by pi.is_cover desc, pi.display_order limit 1),
         c.name,
         coalesce(p.online_hidden, false),
         b.name
    from products p
    join (select ws.product_id, sum(ws.total_quantity - coalesce(ws.reserved_quantity, 0)) as qty
            from warehouse_stock ws where ws.tenant_id = p_tenant group by ws.product_id) s on s.product_id = p.id
    left join categories c on c.id = p.category_id
    left join brands b on b.id = p.brand_id
    left join (
      select oi.product_id, sum(oi.quantity) as n
        from order_items oi
        join orders o on o.id = oi.order_id
       where o.tenant_id = p_tenant and o.status = 'completed' and o.created_at > now() - interval '90 days'
       group by oi.product_id
    ) sold on sold.product_id = p.id
   where p.tenant_id = p_tenant
     and p.deleted_at is null
     and coalesce(p.is_active, true)
     and not coalesce(p.is_variant_parent, false)
     and not coalesce(p.moderation_hidden, false)
     and s.qty > 0
     and (
       coalesce(p_q, '') = ''
       or coalesce(p.name_i18n->>'uz', '') ilike '%' || p_q || '%'
       or coalesce(p.name_i18n->>'ru', '') ilike '%' || p_q || '%'
       or coalesce(b.name, '') ilike '%' || p_q || '%'
       or coalesce(p.sku, '') ilike '%' || p_q || '%'
       or coalesce(p.barcode, '') = p_q
     )
     and (p_category is null or c.name = p_category)
     and (p_brand is null or b.name = p_brand)
   order by (coalesce(p.sale_price, 0) > 0 and not coalesce(p.online_hidden, false)) desc,
            coalesce(sold.n, 0) desc,
            2
   limit least(greatest(p_limit, 1), 401) offset greatest(p_offset, 0);
$f$;
revoke all on function public.public_store_catalog(uuid, text, int, int, text, text) from public, anon, authenticated;
grant execute on function public.public_store_catalog(uuid, text, int, int, text, text) to service_role;
`,
  },
  {
    // Savat havolalari jadvaliga server ruxsati + mijoz qaysi do'kon sahifasidan kelgani va kutilayotgan savat
    id: '2027-01-01-03-cart-handoff-grants',
    sql: String.raw`
grant select, insert, update, delete on public.store_cart_handoffs to service_role;
alter table public.tg_profiles add column if not exists pending_cart text;
alter table public.tg_profiles add column if not exists origin_store text;
`,
  },
  {
    id: '2027-01-02-01-personal-tills',
    sql: String.raw`
      alter table company_settings add column if not exists use_tills boolean not null default true;
      alter table tills add column if not exists owner_profile_id uuid references profiles(id) on delete set null;
      create unique index if not exists tills_owner_branch_uq on tills(owner_profile_id, branch_id) where owner_profile_id is not null;
    `,
  },
];
