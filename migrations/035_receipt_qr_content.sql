-- =====================================================================
-- 035_receipt_qr_content.sql
--
-- Chekdagi QR-kod endi order raqami o'rniga ADMIN belgilagan matnni
-- (link, telefon, yoki istalgan matn) ko'rsatishi mumkin. Bo'sh
-- qoldirilsa — avvalgidek order raqami ishlatiladi.
-- =====================================================================

alter table company_settings
  add column receipt_qr_content text;

comment on column company_settings.receipt_qr_content is 'Chekdagi QR-kodga yoziladigan matn (link/telefon/istalgan matn). Bo''sh bo''lsa — order raqami ishlatiladi.';
