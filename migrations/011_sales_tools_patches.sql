-- =====================================================================
-- 011_sales_tools_patches.sql
-- "Savdo vositalari" guruhi (customers/suppliers/promotions/gift_cards)
-- yozishdan oldin aniqlangan ikkita bo'shliqni yopadi.
-- =====================================================================

-- =====================================================================
-- 1. audit_logs INSERT POLICY'NI KENGAYTIRISH
--    009-patchdagi "audit_logs_insert_admin" — FAQAT admin uchun edi.
--    Lekin customers/suppliers kabi jadvallarni kassir/menejer/operator
--    ham yaratadi/tahrirlaydi — ular HAM o'z amallarini audit qila olishi
--    kerak. Yechim: "admin-only" o'rniga "SELF-ATTRIBUTED" policy —
--    har bir foydalanuvchi FAQAT O'ZINING user_id'si bilan yozuv qo'sha
--    oladi (boshqa birovning nomidan soxta audit yozib bo'lmaydi).
-- =====================================================================
drop policy if exists "audit_logs_insert_admin" on audit_logs;

create policy "audit_logs_insert_self" on audit_logs
  for insert
  with check (user_id = auth.uid());

comment on policy "audit_logs_insert_self" on audit_logs is
  'Har qanday authenticated foydalanuvchi audit_logs''ga yoza oladi, LEKIN faqat user_id = auth.uid() bilan (o''z nomidan). Boshqa foydalanuvchi nomidan soxta audit yozish RLS orqali bloklangan. admin.ts''dagi logAdminAudit() ham shu policy orqali ishlaydi (admin ham o''zining user_id''si bilan yozadi).';

-- =====================================================================
-- 2. CUSTOMERS — FAQAT SOFT-DELETE (products'dagi bilan bir xil bug)
--    "customers_delete" policy admin uchun haqiqiy DELETE'ga ruxsat
--    berardi — bu "soft delete only" tamoyiliga zid (customers.deleted_at
--    ustuni allaqachon shu maqsadda mavjud).
-- =====================================================================
drop policy if exists "customers_delete" on customers;

comment on table customers is
  'Mijozlar. O''CHIRISH (DELETE) DB darajasida RLS orqali TAQIQLANGAN — faqat soft-delete (deleted_at UPDATE) orqali arxivlanadi. deleteCustomerAction() faqat UPDATE ishlatadi.';

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA TUZATILDI:
--   1) audit_logs endi barcha rollar uchun (o'z nomidan) yozish mumkin.
--   2) customers uchun ham hard-delete DB darajasida yopildi.
--
-- XAVF KAMAYISHI:
--   - Avval kassir/operator customers yaratganda/yangilaganda audit
--     yozib bo'lmasdi (RLS bloklardi) — bu "sukut bo'yicha muvaffaqiyat"
--     tarzida jim yutqazilishi mumkin edi (xato tashlanmaydi, chunki
--     audit yozish asosiy amalni to'xtatmaydi — lekin audit izi
--     qolmasdi). Endi har bir rol o'z audit izini qoldiradi.
--   - customers uchun ham products'dagi kabi tasodifiy/niyatli hard
--     delete orqali mijoz tarixini yo'qotish xavfi yopildi.
-- =====================================================================
