-- =====================================================================
-- 036_company_legal_entity_info.sql
--
-- Chekning yuqori qismida (kompaniya nomi ostida) ko'rsatiladigan
-- yuridik/tashkiliy ma'lumot — masalan "YaTT Jasurbek Ikromov" yoki
-- "Avelis MCHJ". Admin Sozlamalar'dan qo'lda kiritadi.
-- =====================================================================

alter table company_settings
  add column legal_entity_info text;

comment on column company_settings.legal_entity_info is 'Chekda ko''rsatiladigan yuridik/tashkiliy ma''lumot (YaTT/MCHJ va h.k.) — qo''lda kiritiladi.';
