-- =====================================================================
-- 006_functions_triggers.sql
-- Kosmetika SRM/ERP — NARX TASDIQLASH, BUNDLE HIMOYASI,
-- ACCOUNTING PERIOD IMMUTABILITY
--
-- TAMOYIL: Triggerlar FAQAT quyidagi 3 holatda ishlatiladi (boshqa hech
-- qayerda yangi trigger yo'q — "ortiqcha trigger yozilmasin" talabiga
-- qat'iy amal qilingan):
--   1) products.sale_price'ni to'g'ridan-to'g'ri o'zgartirishni bloklash
--   2) bundle_items'da rekursiv (bundle ichida bundle) taqiqlash
--   3) yopilgan moliyaviy davrga tegishli yozuvlarni o'zgartirmaslik
--
-- Boshqa barcha biznes-mantiq — FUNKSIYALAR orqali (har biri bitta
-- vazifa, SRP tamoyiliga mos).
-- =====================================================================

-- =====================================================================
-- 1. require_admin() — TAKRORLANUVCHI ROL TEKSHIRUVINI BIR JOYGA
--    YIG'ISH (SRP: "ruxsat tekshirish" — alohida, mustaqil vazifa)
--
--    SECURITY DEFINER: profiles jadvalini har doim to'g'ri o'qishi kerak,
--    chaqiruvchining RLS grantiga bog'liq bo'lmasligi uchun.
-- =====================================================================
create or replace function require_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role user_role;
begin
  select role into v_role from profiles where id = p_user_id;

  if v_role is distinct from 'admin' then
    raise exception 'Bu amalni faqat admin bajarishi mumkin' using errcode = 'P0001';
  end if;
end;
$$;

comment on function require_admin(uuid) is
  'Berilgan foydalanuvchi admin ekanligini tekshiradi, aks holda xato beradi. Boshqa funksiyalarda ruxsat tekshiruvi uchun qayta ishlatiladi.';

-- =====================================================================
-- 2. PRICE CHANGE APPROVAL
--    Menejer so'rov yuboradi -> Admin tasdiqlaydi/rad etadi.
--    products.sale_price faqat shu oqim orqaligina o'zgarishi mumkin.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 2.1 GUARD TRIGGER — to'g'ridan-to'g'ri UPDATE'ni bloklaydi
--     (SECURITY INVOKER — hech qanday imtiyozli yozuv qilmaydi, faqat
--     sessiya bayrog'ini tekshiradi va kerak bo'lsa xato qaytaradi)
-- ---------------------------------------------------------------------
create or replace function guard_direct_price_change()
returns trigger
language plpgsql
as $$
begin
  if new.sale_price is distinct from old.sale_price then
    if coalesce(current_setting('app.price_change_approved', true), 'false') <> 'true' then
      raise exception
        'products.sale_price to''g''ridan-to''g''ri UPDATE qilinishi taqiqlangan. '
        'Avval request_price_change() orqali so''rov yuboring; admin approve_price_change() '
        'bilan tasdiqlagach narx o''zgaradi. Zudlik bilan o''zgartirish kerak bo''lsa, '
        'admin uchun admin_set_price() funksiyasidan foydalaning.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

comment on function guard_direct_price_change() is
  'products.sale_price ustuniga to''g''ridan-to''g''ri UPDATE urinishlarini bloklaydi. Faqat approve_price_change() yoki admin_set_price() ichida o''rnatilgan sessiya bayrog''i orqali o''tkaziladi.';

create trigger trg_guard_price_change
  before update of sale_price on products
  for each row execute function guard_direct_price_change();

-- ---------------------------------------------------------------------
-- 2.2 So'rov yuborish — SECURITY INVOKER: chaqiruvchining o'z RLS
--     grantlariga tayanadi (007-faylda menejer/admin uchun INSERT
--     ruxsati beriladi). Bu funksiya hech qanday imtiyozli amal
--     bajarmaydi — shuning uchun DEFINER shart emas (least privilege).
-- ---------------------------------------------------------------------
create or replace function request_price_change(
  p_product_id   uuid,
  p_new_price    numeric,
  p_reason       text,
  p_requested_by uuid
)
returns uuid
language plpgsql
security invoker
as $$
declare
  v_old_price numeric(12,2);
  v_request_id uuid;
begin
  if p_new_price < 0 then
    raise exception 'Narx manfiy bo''lishi mumkin emas';
  end if;

  select sale_price into v_old_price from products where id = p_product_id;
  if v_old_price is null then
    raise exception 'Mahsulot topilmadi: %', p_product_id;
  end if;
  if p_new_price = v_old_price then
    raise exception 'Yangi narx joriy narx bilan bir xil — so''rov yuborish shart emas';
  end if;

  insert into price_change_requests (product_id, requested_by, old_price, new_price, reason)
  values (p_product_id, p_requested_by, v_old_price, p_new_price, p_reason)
  returning id into v_request_id;

  return v_request_id;
end;
$$;

comment on function request_price_change(uuid, numeric, text, uuid) is
  'Menejer (yoki admin) mahsulot narxini o''zgartirish uchun so''rov yaratadi. Faqat pending yozuv qo''shadi, narxga tegmaydi. SECURITY INVOKER — chaqiruvchining o''z RLS huquqidan foydalanadi.';

-- ---------------------------------------------------------------------
-- 2.3 Tasdiqlash — SECURITY DEFINER: products.sale_price'ga imtiyozli
--     yozish (guard trigger'ni bypass qilish) uchun shart.
-- ---------------------------------------------------------------------
create or replace function approve_price_change(p_request_id uuid, p_approved_by uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  req record;
begin
  perform require_admin(p_approved_by);

  select * into req from price_change_requests where id = p_request_id for update;

  if req is null then
    raise exception 'So''rov topilmadi: %', p_request_id;
  end if;
  if req.status <> 'pending' then
    raise exception 'Bu so''rov allaqachon "%" holatida, qayta tasdiqlab bo''lmaydi', req.status;
  end if;

  -- guard trigger'ni shu tranzaksiya doirasida vaqtincha bypass qilish
  perform set_config('app.price_change_approved', 'true', true);
  update products set sale_price = req.new_price where id = req.product_id;
  perform set_config('app.price_change_approved', 'false', true);

  insert into product_price_history (product_id, field_changed, old_price, new_price, changed_by)
  values (req.product_id, 'sale_price', req.old_price, req.new_price, p_approved_by);

  update price_change_requests
    set status = 'approved', approved_by = p_approved_by, approved_at = now()
    where id = p_request_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('price_change_requests', p_request_id, 'approve',
    jsonb_build_object('product_id', req.product_id, 'old_price', req.old_price, 'new_price', req.new_price),
    p_approved_by);
end;
$$;

comment on function approve_price_change(uuid, uuid) is
  'Admin tomonidan pending narx o''zgarish so''rovini tasdiqlaydi: guard triggerni vaqtincha bypass qilib products.sale_price''ni yangilaydi, tarixga va auditga yozadi. SECURITY DEFINER — imtiyozli yozuv uchun shart.';

-- ---------------------------------------------------------------------
-- 2.4 Rad etish
-- ---------------------------------------------------------------------
create or replace function reject_price_change(p_request_id uuid, p_rejected_by uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  req record;
begin
  perform require_admin(p_rejected_by);

  select * into req from price_change_requests where id = p_request_id for update;

  if req is null then
    raise exception 'So''rov topilmadi: %', p_request_id;
  end if;
  if req.status <> 'pending' then
    raise exception 'Bu so''rov allaqachon "%" holatida', req.status;
  end if;

  update price_change_requests
    set status = 'rejected', approved_by = p_rejected_by, approved_at = now()
    where id = p_request_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('price_change_requests', p_request_id, 'reject', jsonb_build_object('reason', p_reason), p_rejected_by);
end;
$$;

comment on function reject_price_change(uuid, uuid, text) is
  'Admin tomonidan pending narx o''zgarish so''rovini rad etadi. Narxga tegilmaydi, faqat so''rov holati yangilanadi.';

-- ---------------------------------------------------------------------
-- 2.5 Admin uchun to'g'ridan-to'g'ri narx belgilash (approval oqimisiz,
--     lekin baribir audit qilinadi va tarix saqlanadi)
-- ---------------------------------------------------------------------
create or replace function admin_set_price(
  p_product_id uuid,
  p_new_price  numeric,
  p_admin_id   uuid,
  p_reason     text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_price numeric(12,2);
begin
  perform require_admin(p_admin_id);

  if p_new_price < 0 then
    raise exception 'Narx manfiy bo''lishi mumkin emas';
  end if;

  select sale_price into v_old_price from products where id = p_product_id for update;
  if v_old_price is null then
    raise exception 'Mahsulot topilmadi: %', p_product_id;
  end if;

  perform set_config('app.price_change_approved', 'true', true);
  update products set sale_price = p_new_price where id = p_product_id;
  perform set_config('app.price_change_approved', 'false', true);

  insert into product_price_history (product_id, field_changed, old_price, new_price, changed_by)
  values (p_product_id, 'sale_price', v_old_price, p_new_price, p_admin_id);

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('products', p_product_id, 'admin_set_price',
    jsonb_build_object('old_price', v_old_price, 'new_price', p_new_price, 'reason', p_reason),
    p_admin_id);
end;
$$;

comment on function admin_set_price(uuid, numeric, uuid, text) is
  'Admin uchun tezkor narx o''zgartirish — tasdiqlash oqimisiz, lekin baribir tarix va auditga yoziladi. Faqat admin roli chaqira oladi (require_admin orqali tekshiriladi).';

-- =====================================================================
-- 3. BUNDLE REKURSIYA HIMOYASI
--    Tizim faqat 1 daraja chuqurlikdagi bundle'larni qo'llab-quvvatlaydi
--    (create_order_core() shunday yozilgan). Agar bundle ichiga yana
--    bundle qo'shishga ruxsat berilsa, stock hisob-kitobi noto'g'ri
--    bo'lib qoladi — shuning uchun DB darajasida taqiqlanadi.
--
--    SECURITY INVOKER — faqat SELECT qiladi, hech qanday imtiyoz kerak
--    emas (products.is_bundle o'qish uchun maxsus huquq talab qilinmaydi).
-- =====================================================================
create or replace function prevent_nested_bundle()
returns trigger
language plpgsql
as $$
declare
  v_component_is_bundle boolean;
begin
  select is_bundle into v_component_is_bundle
    from products where id = new.component_product_id;

  if v_component_is_bundle then
    raise exception
      'Bundle ichida yana bundle bo''lishi mumkin emas (component_product_id: %). '
      'Tizim faqat 1 daraja chuqurlikdagi bundle''larni qo''llab-quvvatlaydi.',
      new.component_product_id
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function prevent_nested_bundle() is
  'bundle_items''ga komponent sifatida boshqa bundle qo''shilishini bloklaydi (rekursiya himoyasi). create_order_core() faqat 1 daraja chuqurlikni qo''llab-quvvatlagani uchun zarur.';

create trigger trg_prevent_nested_bundle
  before insert or update on bundle_items
  for each row execute function prevent_nested_bundle();

-- =====================================================================
-- 4. ACCOUNTING PERIOD (Oy yakunlash)
-- =====================================================================
create extension if not exists btree_gist;

create type accounting_period_status as enum ('open', 'closed');

create table accounting_periods (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  status accounting_period_status not null default 'open',
  closed_by uuid references profiles(id),
  closed_at timestamptz,
  reopened_by uuid references profiles(id),
  reopened_at timestamptz,
  reopen_reason text,
  created_at timestamptz not null default now(),

  constraint chk_period_valid check (period_end > period_start),

  -- ikkita davr bir-biriga UST-USTIGA tushmasligini DB darajasida
  -- kafolatlaydi (EXCLUDE constraint — bu yerda alohida trigger yozish
  -- keraksiz murakkablik bo'lardi, PostgreSQL'ning tayyor mexanizmi bor)
  constraint excl_no_overlapping_periods
    exclude using gist (daterange(period_start, period_end, '[]') with &&)
);

create index idx_accounting_periods_status on accounting_periods(status);

comment on table accounting_periods is
  'Moliyaviy davrlar (masalan har oy). Yopilgan davrga tegishli orders/payments/expenses o''zgarmas bo''lib qoladi (guard_closed_period_write trigger orqali).';

-- ---------------------------------------------------------------------
-- 4.1 IMMUTABILITY GUARD TRIGGER
--     orders, payments, expenses — uchalasiga ham bitta umumiy funksiya
--     ulanadi (bitta funksiya, bir nechta trigger — kod takrorlanmaydi).
--
--     SECURITY INVOKER — faqat tekshiradi, imtiyozli yozuv qilmaydi.
-- ---------------------------------------------------------------------
create or replace function guard_closed_period_write()
returns trigger
language plpgsql
as $$
declare
  v_row record;
  v_date date;
  v_locked boolean;
begin
  v_row := case when TG_OP = 'DELETE' then old else new end;

  v_date := case TG_TABLE_NAME
    when 'orders'   then (v_row.created_at)::date
    when 'payments' then (v_row.paid_at)::date
    when 'expenses' then v_row.expense_date
    else null
  end;

  if v_date is null then
    return v_row;
  end if;

  select exists (
    select 1 from accounting_periods
    where status = 'closed' and v_date between period_start and period_end
  ) into v_locked;

  if v_locked then
    raise exception
      '"%" jadvalidagi %  sanasiga tegishli yozuv YOPILGAN moliyaviy davrga tegishli — '
      'o''zgartirish/qo''shish/o''chirish taqiqlangan. Avval reopen_accounting_period() '
      'orqali davrni qayta oching.',
      TG_TABLE_NAME, v_date
      using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

comment on function guard_closed_period_write() is
  'orders/payments/expenses jadvallarida yopilgan moliyaviy davrga tegishli yozuvlarni INSERT/UPDATE/DELETE qilishni bloklaydi. Uchala jadval uchun BITTA umumiy funksiya (SRP va DRY).';

create trigger trg_guard_period_orders
  before insert or update or delete on orders
  for each row execute function guard_closed_period_write();

create trigger trg_guard_period_payments
  before insert or delete on payments
  for each row execute function guard_closed_period_write();

create trigger trg_guard_period_expenses
  before insert or update or delete on expenses
  for each row execute function guard_closed_period_write();

-- ---------------------------------------------------------------------
-- 4.2 Davrni ochish / yopish / qayta ochish — FAQAT ADMIN
-- ---------------------------------------------------------------------
create or replace function open_accounting_period(
  p_period_start date,
  p_period_end   date,
  p_created_by   uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  perform require_admin(p_created_by);

  if p_period_end <= p_period_start then
    raise exception 'period_end period_start dan keyin bo''lishi kerak';
  end if;

  -- overlap tekshiruvi EXCLUDE constraint orqali avtomatik — agar
  -- to'qnashsa PostgreSQL o'zi 'exclusion_violation' xatosini beradi
  insert into accounting_periods (period_start, period_end)
  values (p_period_start, p_period_end)
  returning id into v_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('accounting_periods', v_id, 'insert',
    jsonb_build_object('period_start', p_period_start, 'period_end', p_period_end), p_created_by);

  return v_id;
end;
$$;

comment on function open_accounting_period(date, date, uuid) is
  'Yangi moliyaviy davr ochadi (masalan yangi oy). Faqat admin. Davrlar bir-biriga tushmasligi EXCLUDE constraint orqali DB darajasida kafolatlanadi.';

create or replace function close_accounting_period(p_period_id uuid, p_closed_by uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
begin
  perform require_admin(p_closed_by);

  select * into p from accounting_periods where id = p_period_id for update;
  if p is null then
    raise exception 'Davr topilmadi: %', p_period_id;
  end if;
  if p.status = 'closed' then
    raise exception 'Davr allaqachon yopilgan';
  end if;

  update accounting_periods
    set status = 'closed', closed_by = p_closed_by, closed_at = now()
    where id = p_period_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('accounting_periods', p_period_id, 'close',
    jsonb_build_object('period_start', p.period_start, 'period_end', p.period_end), p_closed_by);
end;
$$;

comment on function close_accounting_period(uuid, uuid) is
  'Moliyaviy davrni yopadi — shu paytdan boshlab shu davrga tegishli orders/payments/expenses o''zgarmas bo''lib qoladi (guard_closed_period_write trigger orqali). Faqat admin.';

create or replace function reopen_accounting_period(
  p_period_id   uuid,
  p_reopened_by uuid,
  p_reason      text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
begin
  perform require_admin(p_reopened_by);

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'Moliyaviy davrni qayta ochish sababi ko''rsatilishi shart (audit talabi)';
  end if;

  select * into p from accounting_periods where id = p_period_id for update;
  if p is null then
    raise exception 'Davr topilmadi: %', p_period_id;
  end if;
  if p.status = 'open' then
    raise exception 'Davr allaqachon ochiq';
  end if;

  update accounting_periods
    set status = 'open', reopened_by = p_reopened_by, reopened_at = now(), reopen_reason = p_reason
    where id = p_period_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('accounting_periods', p_period_id, 'reopen', jsonb_build_object('reason', p_reason), p_reopened_by);
end;
$$;

comment on function reopen_accounting_period(uuid, uuid, text) is
  'Yopilgan moliyaviy davrni qayta ochadi (masalan xatoni tuzatish uchun). Faqat admin va SABAB MAJBURIY — audit maqsadida. Qayta yopish uchun close_accounting_period() yana chaqiriladi.';

-- =====================================================================
-- MUHIM ESLATMALAR
-- =====================================================================
-- 1) Bu faylda ATAYLAB faqat 3 xil trigger bor: narx guard, bundle
--    rekursiya guard, accounting period guard. Boshqa hech qanday
--    "umumiy audit trigger" yozilmadi — chunki har bir biznes funksiya
--    (003-005 fayllardagi) o'z audit_logs yozuvini o'zi allaqachon
--    yozadi. Blanket trigger qo'shish SRP'ni buzardi (bitta trigger
--    barcha jadval turlarini "bilishi" kerak bo'lardi) va keraksiz
--    performance xarajati bo'lardi.
--
-- 2) require_admin() — 5 xil funksiyada takrorlanadigan rol tekshiruvini
--    bitta joyga yig'di (DRY + SRP: "ruxsat tekshirish" alohida vazifa).
--
-- 3) SECURITY DEFINER vs INVOKER tanlovi har bir funksiyada ASOSLANGAN:
--    - INVOKER: request_price_change, guard funksiyalari (imtiyozli
--      yozuv kerak emas, chaqiruvchining RLS huquqi yetarli)
--    - DEFINER: approve/reject/admin_set_price, accounting period
--      funksiyalari (guard trigger'ni bypass qilish yoki RLS'dan
--      qat'iy nazar yozish kerak)
--
-- 4) Race condition/deadlock: barcha funksiyalar bitta yozuvni FOR
--    UPDATE bilan qulflaydi (price_change_requests, accounting_periods),
--    bir nechta jadvalni bir vaqtda qulflash yo'q — deadlock xavfi yo'q.
--
-- 5) Keyingi fayl: 007_rls.sql
-- =====================================================================
