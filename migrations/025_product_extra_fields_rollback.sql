-- Rollback: 025_product_extra_fields.sql

alter table products drop constraint if exists products_wholesale_price_check;

alter table products
  drop column if exists is_weighted,
  drop column if exists wholesale_price,
  drop column if exists primary_supplier_id;
