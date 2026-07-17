-- =====================================================================
-- 034_company_tax_id.sql
--
-- Chekda ko'rsatish uchun — STIR/JSHSHR (soliq identifikatsiya raqami).
-- QO'LDA kiritiladi (admin Sozlamalar'dan) — haqiqiy fiskal
-- terminal/modul integratsiyasi EMAS, faqat ma'lumot sifatida chekka
-- chiqariladi.
-- =====================================================================

alter table company_settings
  add column tax_id text;

comment on column company_settings.tax_id is 'STIR/JSHSHR — chekda ko''rsatish uchun, qo''lda kiritiladi.';
