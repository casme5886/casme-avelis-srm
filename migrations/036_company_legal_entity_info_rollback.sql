-- Rollback: 036_company_legal_entity_info.sql
alter table company_settings drop column if exists legal_entity_info;
