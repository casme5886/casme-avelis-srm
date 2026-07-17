-- =====================================================================
-- 012_management_module.sql
-- "Boshqaruv" guruhi (employees/settings/accounting) uchun zarur SQL:
--   1) PIN kod arxitekturasi (pgcrypto orqali, xavfsiz)
--   2) profiles.till_id <-> branch_id mosligini majburiy qilish
--   3) integration_configs — kelajakdagi provayderlar uchun extensible jadval
--   4) Supabase Storage bucket — kompaniya logotipi uchun
-- =====================================================================

-- =====================================================================
-- 1. PIN KOD ARXITEKTURASI
--    Nima uchun kerak: POS terminalida bir nechta kassir bitta
--    qurilmadan foydalanishi mumkin — har safar to'liq email/parol
--    bilan qayta kirish noqulay. PIN — TEZKOR identifikatsiya uchun,
--    ASOSIY autentifikatsiya (Supabase Auth email/parol) ni
--    ALMASHTIRMAYDI, balki QO'SHIMCHA qatlam sifatida ishlaydi
--    (masalan: smena ochishda "PIN kiriting" so'raladi).
--
--    XAVFSIZLIK: PIN hech qachon ochiq matnda saqlanmaydi — pgcrypto
--    (`crypt()` + `gen_salt('bf')`, bcrypt) orqali hash qilinadi, xuddi
--    parollar kabi. Tekshirish ham faqat DB ichida (SECURITY DEFINER
--    funksiya orqali) — hash hech qachon clientga uzatilmaydi.
-- =====================================================================
alter table profiles add column if not exists pin_hash text;
alter table profiles add column if not exists pin_updated_at timestamptz;

comment on column profiles.pin_hash is
  'bcrypt (pgcrypto crypt()) orqali hash qilingan 4-6 xonali PIN kod. Hech qachon ochiq matnda saqlanmaydi/qaytarilmaydi. Faqat verify_employee_pin() orqali tekshiriladi.';

create or replace function set_employee_pin(
  p_employee_id uuid,
  p_new_pin     text,
  p_changed_by  uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role user_role;
begin
  select role into v_actor_role from profiles where id = p_changed_by;

  -- Ruxsat: admin istalgan xodimning PIN'ini o'rnatadi; xodim FAQAT
  -- o'zinikini o'zgartira oladi (odatiy "parolni o'zgartirish" naqshi).
  if p_changed_by <> p_employee_id and v_actor_role is distinct from 'admin' then
    raise exception 'Faqat admin boshqa xodimning PIN kodini o''zgartira oladi'
      using errcode = 'P0001';
  end if;

  if p_new_pin !~ '^[0-9]{4,6}$' then
    raise exception 'PIN kod 4 dan 6 tagacha raqamdan iborat bo''lishi kerak';
  end if;

  update profiles
    set pin_hash = crypt(p_new_pin, gen_salt('bf')),
        pin_updated_at = now()
    where id = p_employee_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('profiles', p_employee_id, 'pin_change',
    jsonb_build_object('changed_by', p_changed_by, 'self_service', p_changed_by = p_employee_id),
    p_changed_by);
end;
$$;

comment on function set_employee_pin(uuid, text, uuid) is
  'PIN kodni o''rnatadi/qayta tiklaydi. Admin — istalgan xodim uchun; xodim — faqat o''zi uchun. PIN bcrypt bilan hash qilinadi, hech qachon ochiq saqlanmaydi.';

create or replace function verify_employee_pin(p_employee_id uuid, p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  select pin_hash into v_hash
    from profiles
    where id = p_employee_id and is_active = true;

  if v_hash is null then
    return false;
  end if;

  return v_hash = crypt(p_pin, v_hash);
end;
$$;

comment on function verify_employee_pin(uuid, text) is
  'PIN kod to''g''riligini tekshiradi (POS tezkor identifikatsiya uchun). Hash hech qachon qaytarilmaydi — faqat boolean natija.';

-- =====================================================================
-- 2. profiles.till_id <-> branch_id MOSLIGINI MAJBURIY QILISH
--    Talab: "Har bir kassir faqat o'z till_id va branch_id ga
--    biriktirilgan bo'lsin" — bu tanlangan kassa tanlangan filialga
--    tegishli ekanligini DB darajasida kafolatlaydi (masalan admin
--    UI'da xato qilib boshqa filial kassasini biriktirib qo'yishi
--    mumkin emas).
-- =====================================================================
create or replace function guard_profile_till_branch_match()
returns trigger
language plpgsql
as $$
declare
  v_till_branch uuid;
begin
  if new.till_id is not null then
    select branch_id into v_till_branch from tills where id = new.till_id;

    if v_till_branch is null then
      raise exception 'Kassa (till) topilmadi: %', new.till_id;
    end if;
    if new.branch_id is null then
      raise exception 'till_id belgilanganda branch_id ham belgilanishi shart';
    end if;
    if v_till_branch <> new.branch_id then
      raise exception
        'Tanlangan kassa boshqa filialga tegishli — avval to''g''ri filialni tanlang'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

comment on function guard_profile_till_branch_match() is
  'profiles.till_id tanlangan filial (branch_id) ga tegishli ekanligini tekshiradi. Kassir noto''g''ri filial kassasiga biriktirilishining oldini oladi.';

create trigger trg_guard_profile_till_branch
  before insert or update of till_id, branch_id on profiles
  for each row execute function guard_profile_till_branch_match();

-- =====================================================================
-- 3. INTEGRATION_CONFIGS — KELAJAKDAGI PROVAYDERLAR UCHUN EXTENSIBLE
--    ARXITEKTURA
--
--    Talab: "Settings modulida keyinchalik SMS, Telegram va boshqa
--    providerlar qo'shilishi uchun extensible arxitektura ishlatilsin".
--
--    company_settings'dagi qattiq ustunlar (telegram_bot_token,
--    sms_provider_config) o'rniga — HAR BIR PROVAYDER O'Z QATORIGA
--    ega: yangi provayder qo'shish = shunchaki yangi QATOR (yangi
--    MIGRATSIYA/USTUN kerak emas).
--
--    ⚠️ XAVFSIZLIK QOIDASI: `config` ustuniga HAQIQIY MAXFIY
--    kalitlar (masalan webhook secret, SMS API key) YOZILMASIN — ular
--    hamon .env orqali (CASME_WEBHOOK_SECRET kabi) boshqariladi. Bu
--    jadval faqat NON-SECRET sozlamalar (masalan "yoqilganmi",
--    "qaysi shablon ishlatiladi", "chat_id") uchun.
-- =====================================================================
create table integration_configs (
  provider text primary key,        -- 'telegram', 'sms', 'casme_webhook', 'avelis_webhook', ...
  is_enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references profiles(id)
);

comment on table integration_configs is
  'Har bir tashqi integratsiya (Telegram, SMS, webhook''lar) uchun bitta qator. Yangi provayder qo''shish uchun yangi ustun/migratsiya SHART EMAS — shunchaki yangi qator qo''shiladi. MAXFIY kalitlar bu yerda emas, .env''da saqlanadi.';

alter table integration_configs enable row level security;

create policy "integration_configs_select" on integration_configs
  for select using (get_my_role() in ('admin', 'menejer'));

create policy "integration_configs_write" on integration_configs
  for insert with check (get_my_role() = 'admin');

create policy "integration_configs_update" on integration_configs
  for update using (get_my_role() = 'admin');

create trigger trg_integration_configs_updated_at
  before update on integration_configs
  for each row execute function set_updated_at();

-- Boshlang'ich qatorlar (mavjud integratsiyalar uchun)
insert into integration_configs (provider, is_enabled, config) values
  ('telegram', false, '{"chat_id": null, "notify_low_stock": true, "notify_new_order": true}'::jsonb),
  ('sms', false, '{"provider_name": null, "templates": {}}'::jsonb),
  ('casme_webhook', true, '{}'::jsonb),
  ('avelis_webhook', true, '{}'::jsonb)
on conflict (provider) do nothing;

-- =====================================================================
-- 4. SUPABASE STORAGE — KOMPANIYA LOGOTIPI UCHUN BUCKET
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('company-assets', 'company-assets', true)
on conflict (id) do nothing;

create policy "company_assets_public_read" on storage.objects
  for select using (bucket_id = 'company-assets');

create policy "company_assets_admin_insert" on storage.objects
  for insert with check (bucket_id = 'company-assets' and get_my_role() = 'admin');

create policy "company_assets_admin_update" on storage.objects
  for update using (bucket_id = 'company-assets' and get_my_role() = 'admin');

create policy "company_assets_admin_delete" on storage.objects
  for delete using (bucket_id = 'company-assets' and get_my_role() = 'admin');

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA QO'SHILDI:
--   1) PIN arxitekturasi — pgcrypto/bcrypt orqali, hech qachon ochiq
--      saqlanmaydi, faqat SECURITY DEFINER funksiyalar orqali
--      o'rnatiladi/tekshiriladi.
--   2) till_id/branch_id mosligi — trigger orqali DB darajasida
--      kafolatlangan (ilova xato qilsa ham buzilmaydi).
--   3) integration_configs — bitta umumiy, kengaytiriladigan jadval;
--      yangi provayder = yangi qator, yangi migratsiya EMAS.
--   4) company-assets Storage bucket — public o'qish (logotip sayt/
--      chekda ko'rinishi uchun), faqat admin yozadi.
--
-- XAVFSIZLIK ESLATMASI:
--   - PIN — QO'SHIMCHA qatlam, asosiy autentifikatsiya emas. PIN orqali
--     Supabase Auth sessiyasi YARATILMAYDI — faqat "joriy sessiyada kim
--     ishlayotgani" ni tezkor tasdiqlash uchun (masalan smena
--     ochilganda). Agar kelajakda PIN orqali TO'LIQ mustaqil kirish
--     (auth sessiyasiz) kerak bo'lsa, bu butunlay boshqa (server-side
--     session) arxitektura talab qiladi — hozirgi PIN shunchaki
--     "qo'shimcha tasdiqlash" darajasida.
--   - integration_configs'da MAXFIY qiymatlar saqlanmasligi ilova
--     darajasida ham nazorat qilinishi kerak (Server Action shu
--     jadvalga secret yozishga urinsa, bu arxitektura buzilgan bo'ladi).
-- =====================================================================
