-- =====================================================================
-- 001_core_rollback.sql
-- 001_core.sql'ni BEKOR QILISH — YAKUNIY BOSQICH (to'liq teardown)
-- Tartib: trigger -> funksiya -> jadval -> tip
--
-- BU FAYL ISHGA TUSHGANDA butun SRM/ERP sxemasi to'liq olib tashlanadi.
-- Faqat 007->006->005->004->003->002 fayllari ALLAQACHON bajarilgandan
-- KEYIN ishga tushirilishi kerak.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TRIGGERLARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop trigger if exists trg_branches_updated_at on branches;
drop trigger if exists trg_profiles_updated_at on profiles;
drop trigger if exists trg_products_updated_at on products;
drop trigger if exists trg_channel_prices_updated_at on product_channel_prices;
drop trigger if exists trg_suppliers_updated_at on suppliers;
drop trigger if exists trg_customers_updated_at on customers;
drop trigger if exists trg_settings_updated_at on company_settings;
drop trigger if exists trg_discount_limits_updated_at on role_discount_limits;

-- ---------------------------------------------------------------------
-- 2. FUNKSIYALARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop function if exists get_my_role();
drop function if exists set_updated_at();

-- ---------------------------------------------------------------------
-- 3. JADVALLARNI O'CHIRISH (FK-xavfsiz tartibda, CASCADE bilan)
-- ---------------------------------------------------------------------
drop table if exists attachments cascade;
drop table if exists price_change_requests cascade;
drop table if exists bundle_items cascade;
drop table if exists product_alternatives cascade;
drop table if exists product_channel_prices cascade;
drop table if exists product_price_history cascade;
drop table if exists products cascade;
drop table if exists brands cascade;
drop table if exists categories cascade;
drop table if exists role_discount_limits cascade;
drop table if exists company_settings cascade;
drop table if exists customers cascade;
drop table if exists suppliers cascade;
drop table if exists loyalty_tiers cascade;
drop table if exists exchange_rates cascade;
drop table if exists currencies cascade;
drop table if exists profiles cascade;
drop table if exists tills cascade;
drop table if exists warehouses cascade;
drop table if exists branches cascade;

-- ---------------------------------------------------------------------
-- 4. TIPLARNI O'CHIRISH (eng oxirida — 'operator' shu bilan birga ketadi)
-- ---------------------------------------------------------------------
drop type if exists user_role;
drop type if exists order_channel;

-- ---------------------------------------------------------------------
-- 5. EXTENSION — ATAYLAB O'CHIRILMAYDI
-- ---------------------------------------------------------------------
-- pgcrypto boshqa sxemalar/loyihalar tomonidan ham ishlatilishi mumkin
-- (gen_random_uuid()). Uni DROP qilish global ta'sir qilishi mumkin,
-- shuning uchun bu yerda ATAYLAB qoldirilgan. Agar chindan kerak bo'lsa:
--   drop extension if exists pgcrypto;
-- qo'lda, alohida tekshirib, ishga tushirilsin.

-- =====================================================================
-- TEKSHIRUV IZOHI (YAKUNIY)
-- =====================================================================
-- - Ushbu fayl ishga tushgach, butun SRM/ERP sxemasi (~65 jadval, barcha
--   funksiya/trigger/tip) database'dan TO'LIQ olib tashlangan bo'ladi.
-- - `auth.users` (Supabase Auth jadvali) BU FAYL TOMONIDAN o'chirilmaydi
--   — u Supabase tizim sxemasiga tegishli, bizning migratsiyamiz faqat
--   unga REFERENCE qilgan (profiles.id -> auth.users.id).
-- - QAYTARILMAS: bu bosqichdan keyin barcha biznes ma'lumotlari
--   (mahsulotlar, buyurtmalar, mijozlar, moliyaviy tarix) YO'QOLADI.
--   Productionda BU FAYLNI ISHGA TUSHIRISHDAN OLDIN to'liq database
--   backup (pg_dump yoki Supabase avtomatik backup) SHART.
-- - Butun rollback ketma-ketligi (007->001) muvaffaqiyatli yakunlangach,
--   database 001_core.sql ishga tushirilishidan OLDINGI holatga
--   qaytadi (bo'sh public sxema, faqat Supabase tizim jadvallari bilan).
-- =====================================================================
