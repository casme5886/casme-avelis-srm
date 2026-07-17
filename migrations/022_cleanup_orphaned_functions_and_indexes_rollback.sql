-- =====================================================================
-- 022_cleanup_orphaned_functions_and_indexes_rollback.sql
-- =====================================================================

-- Indekslarni olib tashlash
drop index if exists idx_orders_cashier_id;
drop index if exists idx_orders_warehouse_id;
drop index if exists idx_orders_created_by;
drop index if exists idx_debts_customer_id;
drop index if exists idx_debts_supplier_id;
drop index if exists idx_debts_order_id;
drop index if exists idx_stock_movements_created_by;
drop index if exists idx_stock_movements_supplier_id;
drop index if exists idx_stock_batches_supplier_id;
drop index if exists idx_stock_batches_purchase_order_id;
drop index if exists idx_stock_batches_created_by;
drop index if exists idx_purchase_orders_warehouse_id;
drop index if exists idx_purchase_orders_created_by;
drop index if exists idx_purchase_order_items_product_id;
drop index if exists idx_audit_logs_user_id;
drop index if exists idx_order_status_history_changed_by;
drop index if exists idx_order_fulfillment_history_changed_by;
drop index if exists idx_product_price_history_changed_by;
drop index if exists idx_price_change_requests_product_id;
drop index if exists idx_price_change_requests_requested_by;
drop index if exists idx_price_change_requests_approved_by;
drop index if exists idx_payments_received_by;
drop index if exists idx_refunds_processed_by;
drop index if exists idx_returns_processed_by;
drop index if exists idx_defects_found_by;
drop index if exists idx_debt_payments_processed_by;
drop index if exists idx_inventory_counts_started_by;
drop index if exists idx_inventory_counts_closed_by;
drop index if exists idx_inventory_count_items_counted_by;
drop index if exists idx_accounting_periods_closed_by;
drop index if exists idx_accounting_periods_reopened_by;
drop index if exists idx_categories_parent_id;
drop index if exists idx_customers_tier_id;
drop index if exists idx_customer_bonus_history_order_id;
drop index if exists idx_expenses_created_by;
drop index if exists idx_gift_card_transactions_order_id;
drop index if exists idx_promotions_gift_product_id;
drop index if exists idx_promotion_targets_brand_id;
drop index if exists idx_promotion_targets_category_id;
drop index if exists idx_product_images_created_by;
drop index if exists idx_product_serials_order_item_id;
drop index if exists idx_product_serials_batch_id;
drop index if exists idx_shift_cash_movements_created_by;
drop index if exists idx_warehouses_branch_id;
drop index if exists idx_attachments_uploaded_by;
drop index if exists idx_telegram_link_tokens_created_by_v2;
drop index if exists idx_integration_configs_updated_by;
drop index if exists idx_company_settings_default_currency;
drop index if exists idx_expenses_currency_code;
drop index if exists idx_gift_cards_currency_code;
drop index if exists idx_product_channel_prices_currency_code;

-- ⚠️ ESLATMA: o'chirilgan ESKI funksiya versiyalari (receive_stock_batch
-- 11-parametrli, create_order_core 15-parametrli) BU ROLLBACK ORQALI
-- TIKLANMAYDI — ular ATAYLAB, XAVFSIZLIK SABABIDAN o'chirilgan
-- (birinchisi himoyasiz, ikkinchisi eskirgan). Agar biror sababdan
-- ularni qayta yaratish zarur bo'lsa, bu — ONGLI, ALOHIDA qaror
-- bo'lishi kerak, avtomatik rollback emas.
