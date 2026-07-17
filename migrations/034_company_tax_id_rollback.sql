-- Rollback: 034_company_tax_id.sql
alter table company_settings drop column if exists tax_id;
