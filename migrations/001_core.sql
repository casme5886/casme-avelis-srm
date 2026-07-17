-- =====================================================================
-- 001_core.sql
-- Kosmetika SRM/ERP — YADRO (CORE) MIGRATSIYASI
-- Tartib: extensions -> enums -> tashkilot (branch/warehouse/till) ->
--         profiles -> infra funksiyalar -> valyuta -> kategoriya/brend ->
--         mahsulotlar (+ narxlash/bundle/alternativ) -> mijoz/yetkazib
--         beruvchi -> sozlamalar/ruxsatlar -> fayl biriktirish
--
-- ESLATMA: Bu faylda faqat JADVALLAR va ikkita INFRA funksiya bor
-- (get_my_role, set_updated_at). Barcha biznes-mantiq funksiyalari va
-- triggerlar (masalan narx tasdiqlash guard, discount limit tekshiruvi,
-- bundle stock mantig'i) — 006_functions_triggers.sql faylida.
-- RLS policy'lar — 007_rls_policies.sql faylida.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. EXTENSIONS
-- ---------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. ENUM TIPLARI (shu fayl doirasida kerak bo'lganlari)
-- ---------------------------------------------------------------------
create type user_role     as enum ('admin', 'kassir', 'omborchi', 'menejer');
create type order_channel as enum ('casme', 'avelis', 'offline');

-- =====================================================================
-- 2. TASHKILOT TUZILISHI (future-proof: ko'p filial/ombor uchun tayyor)
-- =====================================================================
create table branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table warehouses (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references branches(id),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table tills (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  name text not null,                      -- "Kassa-1" ... "Kassa-10"
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (branch_id, name)
);

-- =====================================================================
-- 3. PROFILES (Supabase Auth bilan bog'liq, har bir kassir o'z kassasiga
--    doimiy biriktirilishi mumkin — mustaqil kassa balansi talabi uchun)
-- =====================================================================
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role user_role not null default 'kassir',
  branch_id uuid references branches(id),
  till_id uuid references tills(id),       -- kassir uchun doimiy kassa (ixtiyoriy)
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_profiles_branch on profiles(branch_id);
create index idx_profiles_till on profiles(till_id);

-- =====================================================================
-- 4. INFRA FUNKSIYALAR (boshqa hamma narsadan oldin kerak bo'ladi)
-- =====================================================================

-- joriy foydalanuvchi rolini olish (RLS policy'lar buni ishlatadi)
create or replace function get_my_role()
returns user_role
language sql
security definer
set search_path = public
stable
as $$
  select role from profiles where id = auth.uid();
$$;

-- updated_at ustunini avtomatik yangilash
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_branches_updated_at before update on branches for each row execute function set_updated_at();
create trigger trg_profiles_updated_at before update on profiles for each row execute function set_updated_at();

-- =====================================================================
-- 5. VALYUTA (product_channel_prices shu jadvalga bog'lanadi, shuning
--    uchun mahsulotlardan OLDIN e'lon qilinadi)
-- =====================================================================
create table currencies (
  code text primary key,                   -- 'UZS', 'USD'
  name text not null,
  is_base boolean not null default false
);

create table exchange_rates (
  id uuid primary key default gen_random_uuid(),
  currency_code text not null references currencies(code),
  rate_to_base numeric(14,6) not null check (rate_to_base > 0),
  effective_date date not null,
  created_at timestamptz not null default now(),
  unique (currency_code, effective_date)
);

-- =====================================================================
-- 6. KATEGORIYA / BREND (soft delete bilan)
-- =====================================================================
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  parent_id uuid references categories(id),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 7. MAHSULOTLAR
--    + multi-language (JSONB), bundle bayrog'i, serial-tracking bayrog'i,
--    soft delete
-- =====================================================================
create table products (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  barcode text,                            -- shtrix-kod skaner uchun
  name_i18n jsonb not null default '{}'::jsonb,        -- {"uz":"...","ru":"...","en":"..."}
  description_i18n jsonb not null default '{}'::jsonb,
  category_id uuid references categories(id),
  brand_id uuid references brands(id),
  unit text not null default 'dona',
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),   -- asosiy/standart tannarx
  sale_price numeric(12,2) not null default 0 check (sale_price >= 0),   -- standart (fallback) narx
  image_url text,
  is_bundle boolean not null default false,            -- combo/set mahsulotmi
  has_serial_tracking boolean not null default false,  -- har dona uchun serial raqam kerakmi
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_products_category on products(category_id);
create index idx_products_brand on products(brand_id);
create index idx_products_sku on products(sku);
create index idx_products_barcode on products(barcode);
create index idx_products_name_i18n on products using gin (name_i18n);

create trigger trg_products_updated_at before update on products for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 7.1 Narx o'zgarish tarixi (cost price history — foyda hisobi doim
--     sotuv vaqtidagi order_items.cost_price'dan olinadi, bu jadval
--     esa umumiy tarix/audit uchun)
-- ---------------------------------------------------------------------
create table product_price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  field_changed text not null check (field_changed in ('cost_price', 'sale_price')),
  old_price numeric(12,2),
  new_price numeric(12,2),
  changed_by uuid references profiles(id),
  changed_at timestamptz not null default now()
);

create index idx_price_history_product on product_price_history(product_id);

-- ---------------------------------------------------------------------
-- 7.2 Omni-channel Pricing — bir mahsulot har kanalda boshqa narxda
-- ---------------------------------------------------------------------
create table product_channel_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  channel order_channel not null,
  price numeric(12,2) not null check (price >= 0),
  currency_code text not null default 'UZS' references currencies(code),
  updated_at timestamptz not null default now(),
  unique (product_id, channel)
);

create trigger trg_channel_prices_updated_at before update on product_channel_prices for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 7.3 Product Alternatives — mahsulot tugaganda tavsiya
-- ---------------------------------------------------------------------
create table product_alternatives (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  alternative_product_id uuid not null references products(id) on delete cascade,
  priority int not null default 0,
  check (product_id <> alternative_product_id),
  unique (product_id, alternative_product_id)
);

-- ---------------------------------------------------------------------
-- 7.4 Product Bundles / Combo — set ichidagi komponentlar
-- ---------------------------------------------------------------------
create table bundle_items (
  id uuid primary key default gen_random_uuid(),
  bundle_product_id uuid not null references products(id) on delete cascade,
  component_product_id uuid not null references products(id),
  quantity numeric(12,2) not null check (quantity > 0),
  check (bundle_product_id <> component_product_id),
  unique (bundle_product_id, component_product_id)
);

-- ---------------------------------------------------------------------
-- 7.5 Price Change Approval — menejer so'raydi, admin tasdiqlaydi
--     (haqiqiy narx o'zgarishini bloklovchi trigger 006-faylda yoziladi)
-- ---------------------------------------------------------------------
create table price_change_requests (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  requested_by uuid references profiles(id),
  old_price numeric(12,2) not null,
  new_price numeric(12,2) not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_price_requests_status on price_change_requests(status);

-- =====================================================================
-- 8. LOYALTY DARAJALARI (customers jadvalidan OLDIN kerak)
-- =====================================================================
create table loyalty_tiers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,               -- Silver / Gold / VIP
  min_spend numeric(12,2) not null default 0,
  bonus_multiplier numeric(4,2) not null default 1.0,
  cashback_percent numeric(5,2) not null default 0,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 9. YETKAZIB BERUVCHILAR / MIJOZLAR
-- =====================================================================
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  total_debt numeric(12,2) not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  address text,
  source text,
  tier_id uuid references loyalty_tiers(id),
  bonus_balance numeric(12,2) not null default 0,
  total_debt numeric(12,2) not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_customers_phone on customers(phone);

create trigger trg_suppliers_updated_at before update on suppliers for each row execute function set_updated_at();
create trigger trg_customers_updated_at before update on customers for each row execute function set_updated_at();

-- =====================================================================
-- 10. SOZLAMALAR VA RUXSATLAR
-- =====================================================================

-- ---------------------------------------------------------------------
-- 10.1 Kompaniya sozlamalari — SINGLETON jadval (bitta qatordan iborat)
-- ---------------------------------------------------------------------
create table company_settings (
  id boolean primary key default true,
  constraint single_row check (id),
  tax_percent numeric(5,2) not null default 0,
  default_currency text references currencies(code),
  telegram_bot_token text,
  sms_provider_config jsonb,
  company_name text,
  company_logo_url text,
  receipt_footer_text text,
  updated_at timestamptz not null default now()
);

create trigger trg_settings_updated_at before update on company_settings for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 10.2 Discount Permission — har rol uchun maksimal chegirma foizi
--      (null = cheklanmagan, masalan admin uchun)
-- ---------------------------------------------------------------------
create table role_discount_limits (
  role user_role primary key,
  max_discount_percent numeric(5,2),
  updated_at timestamptz not null default now()
);

create trigger trg_discount_limits_updated_at before update on role_discount_limits for each row execute function set_updated_at();

-- boshlang'ich qiymatlar (biznes talabidan: kassir 10%, menejer 20%, admin cheklanmagan)
insert into role_discount_limits (role, max_discount_percent) values
  ('kassir', 10),
  ('menejer', 20),
  ('admin', null),
  ('omborchi', 0);

-- =====================================================================
-- 11. FAYL / HUJJAT BIRIKTIRISH (polimorfik: mahsulot yoki supplier'ga)
-- =====================================================================
create table attachments (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('product', 'supplier')),
  entity_id uuid not null,
  file_url text not null,
  file_name text,
  uploaded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_attachments_entity on attachments(entity_type, entity_id);

-- =====================================================================
-- 12. BOSHLANG'ICH MA'LUMOTLAR (asosiy valyuta)
-- =====================================================================
insert into currencies (code, name, is_base) values
  ('UZS', 'O''zbek so''mi', true),
  ('USD', 'AQSh dollari', false);

-- =====================================================================
-- MUHIM ESLATMALAR
-- =====================================================================
-- 1) `products.sale_price` — standart/fallback narx. Haqiqiy sotuv narxi
--    kanal bo'yicha `product_channel_prices`'dan olinadi; agar kanal uchun
--    yozuv topilmasa, `products.sale_price` ishlatiladi (bu mantiq
--    create_pos_sale() va create_online_order() funksiyalarida, 006-faylda).
--
-- 2) `price_change_requests` — hozircha faqat so'rov saqlaydigan jadval.
--    `products.sale_price`ni to'g'ridan-to'g'ri UPDATE qilishni bloklovchi
--    trigger va `approve_price_change()` funksiyasi 006-faylda yoziladi
--    (bu fayl faqat sxema, biznes-mantiq keyingi faylda).
--
-- 3) `role_discount_limits.max_discount_percent = null` — "cheklanmagan"
--    degani. Tekshiruv mantig'i (COALESCE bilan) 006-faylda.
--
-- 4) Keyingi fayl: 002_warehouse_batch.sql
--    (warehouse_stock, stock_batches, stock_movements, product_serials,
--     channel_stock_allocations, stock_reservations, purchase_orders)
-- =====================================================================
