-- =====================================================================
-- 020_telegram_bot.sql
-- Telegram Bot moduli — xodim bog'lanishi, xavfsiz link token,
-- yuborish navbati (outbox), RLS, audit integratsiyasi.
-- IDEMPOTENT — qayta ishga tushirilsa xato bermaydi (`if not exists`).
-- =====================================================================

-- =====================================================================
-- 1. TELEGRAM_USERS — Telegram chat ↔ xodim (profiles) bog'lanishi
-- =====================================================================
create table if not exists telegram_users (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references profiles(id) on delete cascade,
  chat_id      bigint unique not null,
  username     text,
  first_name   text,
  last_name    text,
  is_active    boolean not null default true,
  linked_at    timestamptz not null default now(),
  last_seen    timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table telegram_users is
  'Telegram chat_id ↔ profiles(employee_id) bog''lanishi. Bir xodim vaqt o''tishi bilan bir necha marta bog''lanishi mumkin (masalan telefon almashtirganda) — tarix saqlanadi, faqat bittasi is_active=true bo''ladi (pastdagi partial unique index).';
comment on column telegram_users.chat_id is
  'Telegram tomonidan beriladigan noyob chat identifikatori — xabar yuborishda ishlatiladi.';

-- ---------------------------------------------------------------------
-- INDEXLAR
-- ---------------------------------------------------------------------
-- FK ustida indeks — JOIN va CASCADE DELETE samaradorligi uchun
create index if not exists idx_telegram_users_employee on telegram_users(employee_id);

-- Faol xabarnoma oluvchilarni tez topish uchun (notify_admins_and_managers
-- so'rovi asosan shu indeksga tayanadi)
create index if not exists idx_telegram_users_active on telegram_users(chat_id) where is_active = true;

-- Bir xodim uchun FAQAT bitta FAOL Telegram bog'lanishi bo'lishi mumkin
-- (eski/nofaol yozuvlar tarix sifatida qoladi, lekin xabar yuborishda
-- chalkashlik bo'lmasligi uchun aniqlik kerak).
create unique index if not exists idx_one_active_telegram_per_employee
  on telegram_users(employee_id) where is_active = true;

drop trigger if exists trg_telegram_users_updated_at on telegram_users;
create trigger trg_telegram_users_updated_at
  before update on telegram_users
  for each row execute function set_updated_at();

-- =====================================================================
-- 2. TELEGRAM_LINK_TOKENS — bir martalik, muddatli bog'lash tokeni
-- =====================================================================
create table if not exists telegram_link_tokens (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references profiles(id) on delete cascade,
  token       text not null unique default encode(gen_random_bytes(24), 'hex'),
  expires_at  timestamptz not null default (now() + interval '15 minutes'),
  used_at     timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid references profiles(id)
);

comment on table telegram_link_tokens is
  'Admin xodim uchun yaratadigan bir martalik havola tokeni (t.me/<bot>?start=<token>). 15 daqiqada muddati tugaydi, bir marta ishlatilgach used_at o''rnatiladi va qayta ishlatib bo''lmaydi.';
comment on column telegram_link_tokens.token is
  'pgcrypto gen_random_bytes() orqali kriptografik xavfsiz tasodifiy qator (24 bayt = 48 hex belgi) — taxmin qilib topib bo''lmaydi.';

create index if not exists idx_telegram_link_tokens_employee on telegram_link_tokens(employee_id);

-- Faol (hali ishlatilmagan) tokenlarni tez topish — bot /start buyrug'i
-- shu indeksga tayanadi
create index if not exists idx_telegram_link_tokens_pending
  on telegram_link_tokens(token) where used_at is null;

-- =====================================================================
-- 3. TELEGRAM_OUTBOX — yuborish jurnali / muvaffaqiyatsizlik navbati
-- =====================================================================
create table if not exists telegram_outbox (
  id            uuid primary key default gen_random_uuid(),
  chat_id       bigint not null,
  message_text  text not null,
  related_type  text,   -- 'new_order' | 'low_stock' | 'expiring_batch' | 'shift_report' | 'daily_report' | 'overdue_debt'
  related_id    uuid,
  status        text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts      int not null default 0,
  last_error    text,
  created_at    timestamptz not null default now(),
  sent_at       timestamptz
);

comment on table telegram_outbox is
  'Har bir Telegram xabari uchun yozuv. Muvaffaqiyatli yuborish DARHOL sodir bo''lganda ham shu yerga "sent" holatida yoziladi (to''liq audit tarixi) — muvaffaqiyatsizlik esa "failed" + last_error bilan, keyinroq retry-cron orqali qayta uriniladi.';

create index if not exists idx_telegram_outbox_retry
  on telegram_outbox(status, attempts) where status = 'failed';
create index if not exists idx_telegram_outbox_related
  on telegram_outbox(related_type, related_id);
create index if not exists idx_telegram_outbox_created_at
  on telegram_outbox(created_at);

-- =====================================================================
-- 4. RLS
-- =====================================================================
alter table telegram_users enable row level security;
alter table telegram_link_tokens enable row level security;
alter table telegram_outbox enable row level security;

-- telegram_users — admin/menejer ko'radi (kim bog'langanini bilish
-- uchun); FAQAT admin is_active'ni o'zgartira oladi (masalan xodim
-- ketganda qo'lda uzish). INSERT — client tomondan YO'Q (faqat
-- webhook, service-role orqali — bog'lash oqimi Telegram tomondan
-- keladi, foydalanuvchi sessiyasi yo'q).
drop policy if exists "telegram_users_select" on telegram_users;
create policy "telegram_users_select" on telegram_users
  for select using (get_my_role() in ('admin', 'menejer'));

drop policy if exists "telegram_users_update" on telegram_users;
create policy "telegram_users_update" on telegram_users
  for update using (get_my_role() = 'admin');

-- telegram_link_tokens — faqat admin ko'radi va yaratadi (xodimga
-- bog'lash havolasini beradigan shaxs). UPDATE/DELETE yo'q — token
-- "ishlatilgan" holatini FAQAT webhook (service-role) o'rnatadi.
drop policy if exists "telegram_link_tokens_select" on telegram_link_tokens;
create policy "telegram_link_tokens_select" on telegram_link_tokens
  for select using (get_my_role() = 'admin');

drop policy if exists "telegram_link_tokens_insert" on telegram_link_tokens;
create policy "telegram_link_tokens_insert" on telegram_link_tokens
  for insert with check (get_my_role() = 'admin');

-- telegram_outbox — admin/menejer FAQAT o'qiydi (yuborish holatini
-- kuzatish uchun). Yozish har doim service-role/SECURITY DEFINER
-- orqali (Telegram helper to'g'ridan-to'g'ri, foydalanuvchi
-- kontekstisiz yuboradi).
drop policy if exists "telegram_outbox_select" on telegram_outbox;
create policy "telegram_outbox_select" on telegram_outbox
  for select using (get_my_role() in ('admin', 'menejer'));

-- =====================================================================
-- 5. AUDIT_LOGS INTEGRATSIYASI
--    Bog'lash muvaffaqiyati/muvaffaqiyatsizligi va yuborish xatolari
--    audit_logs'ga yoziladi. `user_id` NULL bo'lishi mumkin (bu yerda
--    "tizim" — Telegram webhook/cron — harakat qilmoqda, aniq
--    foydalanuvchi sessiyasi yo'q; audit_logs.user_id ustuni allaqachon
--    NULLABLE, 003-modulda tasdiqlangan).
-- =====================================================================

/**
 * Link tokenni tasdiqlaydi va telegram_users yozuvini yaratadi/yangilaydi
 * — BITTA tranzaksiyada (token tekshiruvi + eski faol bog'lanishni
 * o'chirish + yangisini yaratish + audit). Webhook shu FUNKSIYANI
 * chaqiradi (to'g'ridan-to'g'ri INSERT emas) — barcha biznes qoidalari
 * (muddat, bir martalik ishlatish, "bitta faol bog'lanish") DB
 * darajasida, race-safe tarzda bajariladi.
 */
create or replace function link_telegram_user(
  p_token      text,
  p_chat_id    bigint,
  p_username   text,
  p_first_name text,
  p_last_name  text
)
returns table (success boolean, message text, employee_full_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token_row record;
begin
  select * into v_token_row
    from telegram_link_tokens
    where token = p_token
    for update;

  if v_token_row is null then
    return query select false, 'Token topilmadi'::text, null::text;
    return;
  end if;

  if v_token_row.used_at is not null then
    return query select false, 'Bu havola allaqachon ishlatilgan'::text, null::text;
    return;
  end if;

  if v_token_row.expires_at < now() then
    return query select false, 'Havola muddati tugagan — admin''dan yangisini so''rang'::text, null::text;
    return;
  end if;

  -- Eski faol bog'lanishlarni (agar bo'lsa) nofaol qilamiz — partial
  -- unique index buzilmasligi uchun
  update telegram_users
    set is_active = false
    where employee_id = v_token_row.employee_id and is_active = true;

  insert into telegram_users (employee_id, chat_id, username, first_name, last_name)
  values (v_token_row.employee_id, p_chat_id, p_username, p_first_name, p_last_name)
  on conflict (chat_id) do update
    set employee_id = excluded.employee_id,
        username = excluded.username,
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        is_active = true,
        linked_at = now();

  update telegram_link_tokens set used_at = now() where id = v_token_row.id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('telegram_users', v_token_row.employee_id, 'telegram_link',
    jsonb_build_object('chat_id', p_chat_id, 'username', p_username), null);

  return query
    select true, 'Muvaffaqiyatli bog''landi'::text, p.full_name
    from profiles p where p.id = v_token_row.employee_id;
end;
$$;

comment on function link_telegram_user(text, bigint, text, text, text) is
  'Telegram /start <token> buyrug''i orqali chaqiriladi. Token muddati/holatini tekshiradi, eski faol bog''lanishni yopadi, yangisini yaratadi — race-safe (FOR UPDATE).';

/**
 * Yuborish muvaffaqiyatsiz bo'lganda chaqiriladi — outbox yozuvini
 * "failed" qiladi VA audit_logs'ga ham yozadi (talab: "xatolar audit/
 * logga yozilsin").
 */
create or replace function record_telegram_failure(
  p_outbox_id uuid,
  p_error     text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chat_id bigint;
begin
  update telegram_outbox
    set status = 'failed',
        attempts = attempts + 1,
        last_error = p_error
    where id = p_outbox_id
    returning chat_id into v_chat_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('telegram_outbox', p_outbox_id, 'telegram_send_failed',
    jsonb_build_object('chat_id', v_chat_id, 'error', p_error), null);
end;
$$;

comment on function record_telegram_failure(uuid, text) is
  'Telegram xabar yuborish muvaffaqiyatsiz bo''lganda ishlatiladi — outbox''ni "failed" qiladi va audit_logs''ga yozadi.';

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- SECURITY DEFINER FAQAT 2 TA FUNKSIYADA (talab bo'yicha "faqat zarur
-- joyda"):
--   1) link_telegram_user() — Telegram webhook kontekstida foydalanuvchi
--      Supabase sessiyasi UMUMAN yo'q, shuning uchun RLS orqali emas,
--      FUNKSIYA ICHIDAGI tekshiruvlar (token muddati/holati) orqali
--      himoyalanadi. FOR UPDATE — race-safe (ikki marta bosilsa ham
--      token faqat bir marta ishlatiladi).
--   2) record_telegram_failure() — xuddi shunday, tizim (webhook/cron)
--      kontekstida chaqiriladi, audit_logs.user_id qasddan NULL.
--
-- BOSHQA HAMMA YOZISH — TypeScript tomondan SERVICE-ROLE client orqali
-- to'g'ridan-to'g'ri (masalan telegram_outbox'ga "pending"/"sent"
-- yozuvlarini qo'shish) — bu ATAYLAB SECURITY DEFINER emas, chunki
-- webhook/cron route'lar allaqachon service-role ishlatadi (RLS'ni
-- baribir bypass qiladi) — qo'shimcha DEFINER qatlami keraksiz
-- murakkablik bo'lardi.
--
-- IDEMPOTENTLIK: barcha `create table`/`create index` — `if not exists`;
-- funksiyalar — `create or replace`. Migratsiya xavfsiz qayta ishga
-- tushiriladi.
-- =====================================================================
