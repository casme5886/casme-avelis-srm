-- =====================================================================
-- 021_fix_period_guard_trigger.sql
-- 🔴 KRITIK TUZATISH: guard_closed_period_write() funksiyasi orders/
-- payments/expenses jadvallariga ODDIY INSERT qilishning o'zida xato
-- bilan qulardi (haqiqiy funksional test — bot buyruqlari uchun test
-- ma'lumoti tayyorlashda — orqali birinchi marta aniqlandi).
--
-- SABAB: `v_row record;` — umumiy (generic) RECORD turi. PL/pgSQL
-- `case TG_TABLE_NAME when 'orders' then v_row.created_at when
-- 'payments' then v_row.paid_at ...` kabi CASE ichida v_row.FIELD
-- (nuqta-notatsiya) orqali murojaat qilinganda, PL/pgSQL BARCHA
-- CASE tarmoqlaridagi maydon nomlarini (created_at, paid_at,
-- expense_date) v_row ustida MAVJUDLIGINI TEKSHIRADI — hatto
-- TG_TABLE_NAME mos kelmagan (ishlatilmaydigan) tarmoqlar uchun ham.
-- Natijada `orders` jadvaliga INSERT qilinganda "record has no field
-- paid_at" xatosi chiqadi (chunki orders'da paid_at ustuni yo'q).
--
-- YECHIM: `to_jsonb(v_row) ->> 'field'` — jsonb orqali dinamik
-- maydonga murojaat, compile-time field-mavjudlik tekshiruvisiz.
-- =====================================================================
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

  -- # TUZATILDI: to_jsonb(...) ->> orqali — record turi field
  -- nomlarini oldindan tekshirmaydi, faqat runtime'da mavjud bo'lgan
  -- kalitni oladi (mavjud bo'lmasa NULL, xato emas).
  v_date := case TG_TABLE_NAME
    when 'orders'   then (to_jsonb(v_row) ->> 'created_at')::date
    when 'payments' then (to_jsonb(v_row) ->> 'paid_at')::date
    when 'expenses' then (to_jsonb(v_row) ->> 'expense_date')::date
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
      'Bu sana (%) yopilgan moliyaviy davrga tegishli — %/%/% jadvalida o''zgartirish qilib bo''lmaydi',
      v_date, TG_TABLE_NAME, TG_OP, TG_TABLE_NAME
      using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- XAVF QANDAY EDI: bu bug PRODUCTIONGA SHU HOLICHA CHIQARILGANDA —
-- create_order_core() (demak POS sotuvi, online buyurtma qabul qilish
-- — TIZIMNING ASOSIY FUNKSIYASI) HAR SAFAR ishlamay qolardi, chunki
-- orders jadvaliga har qanday INSERT shu trigger orqali o'tadi. Bu —
-- "hamma narsa build bo'ldi, hamma narsa typecheck'dan o'tdi" degani
-- "hamma narsa ISHLAYDI" degani EMASLIGINING yaqqol dalili — TypeScript
-- va SQL sintaksisi to'g'ri bo'lsa ham, PL/pgSQL RUNTIME xatosi faqat
-- HAQIQIY ma'lumot bilan INSERT qilinganda namoyon bo'ladi.
--
-- QANDAY TOPILDI: Telegram bot buyruqlari uchun test ma'lumoti
-- tayyorlashda (`orders`ga oddiy INSERT) — demak REAL FUNKSIONAL TEST
-- yozishning qiymati shu yerda yana bir bor tasdiqlandi.
-- =====================================================================
