-- =====================================================================
-- 006_functions_triggers_rollback.sql
-- 006_functions_triggers.sql'ni BEKOR QILISH
-- Tartib: triggerlar -> funksiyalar -> jadval -> tip
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TRIGGERLARNI O'CHIRISH (funksiyalardan OLDIN)
-- ---------------------------------------------------------------------
drop trigger if exists trg_guard_price_change on products;
drop trigger if exists trg_prevent_nested_bundle on bundle_items;
drop trigger if exists trg_guard_period_orders on orders;
drop trigger if exists trg_guard_period_payments on payments;
drop trigger if exists trg_guard_period_expenses on expenses;

-- ---------------------------------------------------------------------
-- 2. FUNKSIYALARNI O'CHIRISH
--    (avval require_admin()ga bog'liq bo'lganlar, keyin require_admin())
-- ---------------------------------------------------------------------
drop function if exists approve_price_change(uuid, uuid);
drop function if exists reject_price_change(uuid, uuid, text);
drop function if exists admin_set_price(uuid, numeric, uuid, text);
drop function if exists open_accounting_period(date, date, uuid);
drop function if exists close_accounting_period(uuid, uuid);
drop function if exists reopen_accounting_period(uuid, uuid, text);

drop function if exists request_price_change(uuid, numeric, text, uuid);
drop function if exists guard_direct_price_change();
drop function if exists prevent_nested_bundle();
drop function if exists guard_closed_period_write();

-- require_admin() eng oxirida (yuqoridagilar unga bog'liq edi)
drop function if exists require_admin(uuid);

-- ---------------------------------------------------------------------
-- 3. JADVALNI O'CHIRISH
-- ---------------------------------------------------------------------
drop table if exists accounting_periods cascade;

-- ---------------------------------------------------------------------
-- 4. TIPNI O'CHIRISH (eng oxirida)
-- ---------------------------------------------------------------------
drop type if exists accounting_period_status;

-- ESLATMA: btree_gist extensioni ATAYLAB o'chirilmadi — boshqa
-- funksionallik unga bog'liq bo'lishi mumkin, va uni qoldirish
-- xavfsiz (hech qanday obyekt yaratmaydi, faqat operator qo'shadi).

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- - products.sale_price endi ERKIN UPDATE qilinadi (guard trigger
--   o'chirilgani uchun) — bu 001-darajaga qaytish, kutilgan holat.
-- - bundle_items'ga endi nested bundle qo'shish CHEKLANMAYDI — agar
--   001-005 hali faol bo'lsa va bundle funksionalligi ishlatilsa, buni
--   ilova darajasida nazorat qilish zarurligini eslatib o'tamiz.
-- - accounting_periods jadvali va unga bog'liq barcha yozuvlar
--   (CASCADE orqali) butunlay yo'qoldi — bu QAYTARILMAS ma'lumot
--   yo'qotish, productionda ishga tushirishdan oldin albatta backup
--   olinishi kerak.
-- - require_admin() o'chirilgani uchun, agar boshqa hech qaysi modul
--   uni ishlatmasa (006'dan tashqari hech kim ishlatmaydi), xavfsiz.
-- =====================================================================
