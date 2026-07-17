-- =====================================================================
-- 017_seed_data.sql
-- Boshlang'ich production seed — filial, ombor, 10 kassa,
-- company_settings. IDEMPOTENT — qayta ishga tushirilsa xato bermaydi.
--
-- ESLATMA: admin/menejer/kassir/operator FOYDALANUVCHILARI bu faylda
-- YO'Q — chunki ular avval Supabase AUTH tizimida yaratilishi kerak
-- (pgcrypto/SQL orqali auth.users'ga to'g'ridan-to'g'ri yozish tavsiya
-- ETILMAYDI — Supabase buni maxsus Admin API orqali boshqarishni
-- talab qiladi). Foydalanuvchilar uchun alohida
-- `scripts/seed-users.mjs` skripti yozilgan (quyida).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. FILIAL
-- ---------------------------------------------------------------------
insert into branches (name, address, phone, is_active)
select 'Bosh do''kon', 'Toshkent sh., Chilonzor tumani', '+998901234567', true
where not exists (select 1 from branches);

-- ---------------------------------------------------------------------
-- 2. OMBOR (shu filialga bog'langan)
-- ---------------------------------------------------------------------
insert into warehouses (branch_id, name, is_active)
select b.id, 'Markaziy ombor', true
from branches b
where not exists (select 1 from warehouses)
limit 1;

-- ---------------------------------------------------------------------
-- 3. 10 TA KASSA (shu filialga bog'langan)
-- ---------------------------------------------------------------------
insert into tills (branch_id, name, is_active)
select b.id, 'Kassa-' || gs.n, true
from branches b
cross join generate_series(1, 10) as gs(n)
where not exists (select 1 from tills)
limit 10;

-- ---------------------------------------------------------------------
-- 4. COMPANY_SETTINGS — 008-patchda seed qilingan singleton qatorni
--    haqiqiy qiymatlar bilan yangilash (idempotent — UPDATE)
-- ---------------------------------------------------------------------
update company_settings
set company_name = 'Casme & Avelis',
    tax_percent = 0,
    default_currency = 'UZS',
    receipt_footer_text = 'Xaridingiz uchun rahmat!'
where id = true;

-- Agar negadir company_settings qatori umuman bo'lmasa (008-patch
-- ishga tushirilmagan holat) — ehtiyot uchun:
insert into company_settings (id, company_name, tax_percent, default_currency, receipt_footer_text)
select true, 'Casme & Avelis', 0, 'UZS', 'Xaridingiz uchun rahmat!'
where not exists (select 1 from company_settings);

-- =====================================================================
-- TEKSHIRUV
-- =====================================================================
-- Ishga tushirilgandan keyin quyidagi so'rov bilan tasdiqlang:
--   select (select count(*) from branches) as branches,
--          (select count(*) from warehouses) as warehouses,
--          (select count(*) from tills) as tills,
--          (select count(*) from company_settings) as settings;
-- Kutilgan natija: 1, 1, 10, 1
-- =====================================================================
