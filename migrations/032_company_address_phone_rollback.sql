-- Rollback: 032_company_address_phone.sql

alter table company_settings
  drop column if exists company_address,
  drop column if exists company_phone;
