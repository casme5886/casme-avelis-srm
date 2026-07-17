-- =====================================================================
-- 028_payment_methods_and_customer_gender.sql
--
-- 1) `payment_methods` — admin tomonidan yoqilishi/o'chirilishi mumkin
--    bo'lgan to'lov turlari ro'yxati. `code` ustuni MAVJUD `payment_type`
--    enumiga bog'langan (naqd/karta/click/payme/qarz) — yangi enum
--    qiymati QO'SHILMAYDI (bu xavfsizroq — production'da enum
--    o'zgartirish og'ir operatsiya). Admin faqat ULARDAN qaysi
--    birini POS'da ko'rsatish va qanday nom bilan ko'rsatishni
--    boshqaradi.
--
-- 2) `customers.gender` — ixtiyoriy, POS'dan mijoz yaratishda.
-- =====================================================================

create type customer_gender as enum ('erkak', 'ayol');

alter table customers add column gender customer_gender;

create table payment_methods (
  id uuid primary key default gen_random_uuid(),
  code payment_type not null unique,
  display_name text not null,
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into payment_methods (code, display_name, sort_order) values
  ('naqd', 'Naqd', 1),
  ('karta', 'Plastik karta', 2),
  ('click', 'Click', 3),
  ('payme', 'Payme', 4);

alter table payment_methods enable row level security;

create policy "payment_methods_select_all" on payment_methods
  for select using (auth.role() = 'authenticated');

create policy "payment_methods_admin_insert" on payment_methods
  for insert with check (get_my_role() = 'admin');

create policy "payment_methods_admin_update" on payment_methods
  for update using (get_my_role() = 'admin');

create policy "payment_methods_admin_delete" on payment_methods
  for delete using (get_my_role() = 'admin');

create trigger trg_payment_methods_updated_at
  before update on payment_methods
  for each row execute function set_updated_at();

comment on table payment_methods is 'POS''da ko''rsatiladigan to''lov turlari — admin yoqadi/o''chiradi, nomini o''zgartiradi. code mavjud payment_type enumiga bog''langan, yangi enum qiymati qo''shilmaydi.';
comment on column customers.gender is 'Ixtiyoriy — POS''dan mijoz yaratishda kiritiladi.';
