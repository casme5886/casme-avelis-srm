-- =====================================================================
-- 008_pre_production_patch_rollback.sql
-- 008_pre_production_patch.sql'ni BEKOR QILISH
-- =====================================================================

drop view if exists v_customer_debt_check;

-- comment'larni tozalash (ixtiyoriy, lekin toza rollback uchun)
comment on column customers.total_debt is null;
comment on table company_settings is null;

drop index if exists idx_payments_paid_at;

-- Seed qatorni o'chirish — DIQQAT: agar admin bu orada Settings
-- sahifasi orqali haqiqiy ma'lumot kiritgan bo'lsa, bu QAYTARILMAS
-- yo'qotiladi. Productionda bu qatorni faqat ongli ravishda o'chiring.
delete from company_settings where id = true;

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- - Bu rollback boshqa hech qanday jadval yoki funksiyaga bog'liq emas,
--   mustaqil va xavfsiz ishga tushadi.
-- - company_settings qatorini o'chirish ilova sozlamalarini yo'qotadi —
--   agar productionda haqiqiy sozlamalar kiritilgan bo'lsa, buni bajarish
--   oldidan albatta tasdiqlash so'ralsin.
-- =====================================================================
