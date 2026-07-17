-- Rollback: 035_receipt_qr_content.sql
alter table company_settings drop column if exists receipt_qr_content;
