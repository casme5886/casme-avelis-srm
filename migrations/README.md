# Database Migrations

Barcha 24 migratsiya (+ mos rollback fayllar) — Supabase SQL Editor yoki `psql` orqali, **quyidagi ANIQ tartibda**, bittalab ishga tushiring.

```
001_core.sql
002_warehouse_batch.sql
003_orders_pos.sql
004_commerce_extras.sql
005_operations.sql
006_functions_triggers.sql
007a_add_operator_role.sql   ← MUHIM: 007_rls.sql'dan OLDIN, ALOHIDA so'rovda
007_rls.sql
008_pre_production_patch.sql
008_api_foundation_patches.sql
009_admin_security_patches.sql
010_operations_commerce_patches.sql
011_sales_tools_patches.sql
012_management_module.sql
013_product_images.sql
014_po_refactor_patch.sql
015_final_audit_patches.sql
016_product_images_enterprise.sql
017_seed_data.sql
018_security_definer_hardening.sql
019_reports_performance.sql
020_telegram_bot.sql
021_fix_period_guard_trigger.sql
022_cleanup_orphaned_functions_and_indexes.sql
023_telegram_retry_backoff_column.sql
024_cleanup_additional_orphaned_wrappers.sql
```

⚠️ **`007a_add_operator_role.sql` alohida ishga tushirilishi shart** — `ALTER TYPE ... ADD VALUE` PostgreSQL'da bir tranzaksiyada boshqa DDL bilan birga bo'lishi mumkin emas. Agar `007_rls.sql` bilan bitta so'rovda yuborilsa, migratsiya xato bilan to'xtaydi.

## Tasdiqlash so'rovi (barcha 24 fayldan keyin)

```sql
select
  (select count(*) from pg_tables where schemaname='public') as jadvallar,
  (select count(*) from pg_tables where schemaname='public' and rowsecurity) as rls_yoqilgan,
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and proname in ('create_order_core','receive_stock_batch','create_pos_sale','create_online_order')) as funksiya_versiyalari;
-- Kutilgan: jadvallar = rls_yoqilgan (barcha jadvalda RLS), funksiya_versiyalari = 4
```

## Rollback

Har bir migratsiyaning mos `_rollback.sql` fayli bor (`007a` va ba'zi sof-DDL patchlar bundan mustasno — ular haqida har bir faylning ichidagi izohga qarang). Rollback'lar **teskari tartibda** qo'llanilishi kerak.

## `017_seed_data.sql` nima yaratadi

1 filial, 1 markaziy ombor, 10 kassa, `company_settings` — idempotent (bir necha marta ishga tushirsa ham xato bermaydi).

Xodimlarni yaratish uchun (Supabase Auth Admin API talab qilingani sababli SQL orqali bo'lmaydi):
```bash
npm run seed:users
```
