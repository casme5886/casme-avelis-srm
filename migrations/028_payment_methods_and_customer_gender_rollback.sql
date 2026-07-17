-- Rollback: 028_payment_methods_and_customer_gender.sql

drop trigger if exists trg_payment_methods_updated_at on payment_methods;
drop table if exists payment_methods;

alter table customers drop column if exists gender;
drop type if exists customer_gender;
