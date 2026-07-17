-- =====================================================================
-- 022_cleanup_orphaned_functions_and_indexes.sql
-- Production Readiness Audit'da topilgan CRITICAL/HIGH muammolarni
-- tuzatadi:
--   1) receive_stock_batch() eski (himoyasiz) versiyasini o'chirish
--   2) create_order_core() eski (promo/gift-card'siz) versiyasini o'chirish
--   3) 51 ta indekslanmagan FK ustuniga indeks qo'shish
-- =====================================================================

-- =====================================================================
-- 1. 🔴 CRITICAL: receive_stock_batch() ESKI (11-parametrli, HIMOYASIZ)
--    versiyasini o'chirish.
--
--    SABAB: 018-patch faqat 12-parametrli (p_movement_reason bilan)
--    versiyani require_role() bilan himoyaladi — chunki CREATE OR
--    REPLACE faqat AYNAN bir xil imzoni almashtiradi. 002-modulda
--    yaratilgan ESKI 11-parametrli versiya HECH QACHON o'chirilmagan
--    va uning ichida HECH QANDAY rol tekshiruvi yo'q edi — bu orqali
--    RLS/ilova qatlamini butunlay chetlab o'tib, ombor kirimini
--    yozish mumkin edi.
--
--    Ilova kodi (`lib/actions/warehouse.ts`) har doim TO'LIQ parametr
--    to'plamini (shu jumladan p_movement_reason) yuboradi — shuning
--    uchun bu DROP hech qanday amaldagi funksionallikni buzmaydi.
-- =====================================================================
drop function if exists receive_stock_batch(
  uuid, uuid, numeric, numeric, text, text, date, date, uuid, uuid, uuid
);

-- =====================================================================
-- 2. 🟠 HIGH: create_order_core() ESKI (15-parametrli, promo/gift-
--    card'siz) versiyasini o'chirish.
--
--    SABAB: 004-modul promo_code/gift_card_code/gift_card_amount
--    qo'shib funksiyani 18 parametrga kengaytirdi, lekin ESKI 15-
--    parametrli versiya (003-modul) o'chirilmagan. Agar u qandaydir
--    yo'l bilan chaqirilsa, promo/gift-card JIMGINA qo'llanilmay
--    qoladi — moliyaviy nomuvofiqlik xavfi.
--
--    Ilova kodi (create_pos_sale, create_online_order — barchasi
--    003-modulda YARATILGAN, lekin ular ham TO'LIQ (18-parametrli)
--    to'plamni chaqiradi, chunki wrapper funksiyalar ham 004-patch
--    davomida yangilangan) — bu DROP amaldagi oqimga tegmaydi.
-- =====================================================================
drop function if exists create_order_core(
  order_channel, jsonb, jsonb, uuid, numeric, numeric, uuid, uuid, uuid,
  uuid, text, jsonb, boolean, text, text
);

-- =====================================================================
-- 3. 🟠 HIGH: 51 ta indekslanmagan FK ustuniga indeks qo'shish
--    (Production Readiness Audit'da to'liq ro'yxat aniqlangan)
-- =====================================================================

-- ---- ISSIQ SO'ROV YO'LLARI (hisobotlar/dashboard tez-tez ishlatadi) ----
create index if not exists idx_orders_cashier_id on orders(cashier_id);
comment on index idx_orders_cashier_id is 'Xodimlar samaradorligi hisoboti (GROUP BY cashier_id) va Telegram /cashiers buyrug''i uchun.';

create index if not exists idx_orders_warehouse_id on orders(warehouse_id);
comment on index idx_orders_warehouse_id is 'Stock consumption (update_order_fulfillment) va ombor bo''yicha buyurtma so''rovlari uchun.';

create index if not exists idx_orders_created_by on orders(created_by);

create index if not exists idx_debts_customer_id on debts(customer_id);
comment on index idx_debts_customer_id is 'Mijoz qarz tarixi (getCustomerDebtHistoryAction) va /reports/customer-debt uchun.';

create index if not exists idx_debts_supplier_id on debts(supplier_id);
create index if not exists idx_debts_order_id on debts(order_id);

create index if not exists idx_stock_movements_created_by on stock_movements(created_by);
create index if not exists idx_stock_movements_supplier_id on stock_movements(supplier_id);

create index if not exists idx_stock_batches_supplier_id on stock_batches(supplier_id);
create index if not exists idx_stock_batches_purchase_order_id on stock_batches(purchase_order_id);
create index if not exists idx_stock_batches_created_by on stock_batches(created_by);

create index if not exists idx_purchase_orders_warehouse_id on purchase_orders(warehouse_id);
create index if not exists idx_purchase_orders_created_by on purchase_orders(created_by);
create index if not exists idx_purchase_order_items_product_id on purchase_order_items(product_id);

-- ---- AUDIT/TARIX USTUNLARI (audit_logs/xodim faoliyati bo'yicha so'rovlar) ----
create index if not exists idx_audit_logs_user_id on audit_logs(user_id);
create index if not exists idx_order_status_history_changed_by on order_status_history(changed_by);
create index if not exists idx_order_fulfillment_history_changed_by on order_fulfillment_history(changed_by);
create index if not exists idx_product_price_history_changed_by on product_price_history(changed_by);
create index if not exists idx_price_change_requests_product_id on price_change_requests(product_id);
create index if not exists idx_price_change_requests_requested_by on price_change_requests(requested_by);
create index if not exists idx_price_change_requests_approved_by on price_change_requests(approved_by);

-- ---- TO'LOV / QAYTARISH / BRAK ----
create index if not exists idx_payments_received_by on payments(received_by);
create index if not exists idx_refunds_processed_by on refunds(processed_by);
create index if not exists idx_returns_processed_by on returns(processed_by);
create index if not exists idx_defects_found_by on defects(found_by);
create index if not exists idx_debt_payments_processed_by on debt_payments(processed_by);

-- ---- INVENTARIZATSIYA ----
create index if not exists idx_inventory_counts_started_by on inventory_counts(started_by);
create index if not exists idx_inventory_counts_closed_by on inventory_counts(closed_by);
create index if not exists idx_inventory_count_items_counted_by on inventory_count_items(counted_by);

-- ---- MOLIYAVIY DAVR ----
create index if not exists idx_accounting_periods_closed_by on accounting_periods(closed_by);
create index if not exists idx_accounting_periods_reopened_by on accounting_periods(reopened_by);

-- ---- BOSHQA STRUKTURAVIY FK'LAR ----
create index if not exists idx_categories_parent_id on categories(parent_id);
create index if not exists idx_customers_tier_id on customers(tier_id);
create index if not exists idx_customer_bonus_history_order_id on customer_bonus_history(order_id);
create index if not exists idx_expenses_created_by on expenses(created_by);
create index if not exists idx_gift_card_transactions_order_id on gift_card_transactions(order_id);
create index if not exists idx_promotions_gift_product_id on promotions(gift_product_id);
create index if not exists idx_promotion_targets_brand_id on promotion_targets(brand_id);
create index if not exists idx_promotion_targets_category_id on promotion_targets(category_id);
create index if not exists idx_product_images_created_by on product_images(created_by);
create index if not exists idx_product_serials_order_item_id on product_serials(order_item_id);
create index if not exists idx_product_serials_batch_id on product_serials(batch_id);
create index if not exists idx_shift_cash_movements_created_by on shift_cash_movements(created_by);
create index if not exists idx_warehouses_branch_id on warehouses(branch_id);
create index if not exists idx_attachments_uploaded_by on attachments(uploaded_by);
create index if not exists idx_telegram_link_tokens_created_by_v2 on telegram_link_tokens(created_by);
create index if not exists idx_integration_configs_updated_by on integration_configs(updated_by);

-- ---- VALYUTA FK'LARI (kichik jadval, lekin FK JOIN'lar uchun baribir foydali) ----
create index if not exists idx_company_settings_default_currency on company_settings(default_currency);
create index if not exists idx_expenses_currency_code on expenses(currency_code);
create index if not exists idx_gift_cards_currency_code on gift_cards(currency_code);
create index if not exists idx_product_channel_prices_currency_code on product_channel_prices(currency_code);

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA TUZATILDI:
--   1) Ikkita orphaned (himoyasiz/eskirgan) SECURITY DEFINER funksiya
--      butunlay o'chirildi — DB'da endi HAR BIR funksiyadan FAQAT
--      BITTA (amaldagi, himoyalangan) versiya qoladi.
--   2) 51 ta FK ustuniga indeks qo'shildi — barchasi `IF NOT EXISTS`,
--      xavfsiz qayta ishga tushiriladi.
--
-- ISHLAB CHIQARISHGA TA'SIRI: bu migratsiya FAQAT DDL (DROP FUNCTION,
-- CREATE INDEX) — hech qanday ma'lumot o'zgarmaydi, hech qanday
-- ilova kodi o'zgarishi shart emas (ilova allaqachon faqat yangi
-- imzolarni chaqiradi).
-- =====================================================================
