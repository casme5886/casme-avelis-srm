-- =====================================================================
-- 032_company_address_phone.sql
--
-- Chekda ko'rsatish uchun — kompaniya manzili va telefon raqami.
-- `company_settings`da mavjud emas edi (faqat nom, logo, chek pastki
-- matni bor edi).
-- =====================================================================

alter table company_settings
  add column company_address text,
  add column company_phone text;

comment on column company_settings.company_address is 'Chekda ko''rsatiladigan do''kon manzili.';
comment on column company_settings.company_phone is 'Chekda ko''rsatiladigan telefon raqami.';
