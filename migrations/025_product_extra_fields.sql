-- =====================================================================
-- 025_product_extra_fields.sql
--
-- Yangi mahsulot formasiga qo'shimcha maydonlar:
--   - is_weighted          — og'irlik bo'yicha sotiladigan mahsulotmi
--   - wholesale_price      — ulgurji savdo narxi
--   - primary_supplier_id  — asosiy yetkazib beruvchi (ixtiyoriy)
--
-- MAVJUD ustunlarga TEGILMAYDI. `unit`, `description_i18n`,
-- `has_serial_tracking` allaqachon mavjud edi — ular qayta ishlatildi
-- (Единица измерения, Описание, Маркировачный продукт uchun).
-- =====================================================================

alter table products
  add column is_weighted boolean not null default false,
  add column wholesale_price numeric(12,2) not null default 0,
  add column primary_supplier_id uuid references suppliers(id);

alter table products
  add constraint products_wholesale_price_check check (wholesale_price >= 0);

comment on column products.is_weighted is 'Og''irlik (kg) bo''yicha sotiladigan mahsulotmi (aks holda dona/birlik bo''yicha)';
comment on column products.wholesale_price is 'Ulgurji savdo narxi — sale_price''dan alohida, POS/order narxlariga ta''sir qilmaydi (hozircha faqat ma''lumot uchun)';
comment on column products.primary_supplier_id is 'Asosiy yetkazib beruvchi — ixtiyoriy, faqat ma''lumot uchun (purchase_order bilan bog''liq emas)';
