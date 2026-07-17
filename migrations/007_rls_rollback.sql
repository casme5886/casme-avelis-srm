-- =====================================================================
-- 007_rls_rollback.sql
-- 007_rls.sql'ni BEKOR QILISH
-- Tartib: policy'lar -> RLS o'chirish -> triggerlar -> funksiyalar
--
-- ESLATMA: 007a_add_operator_role.sql (user_role enumiga 'operator'
-- qo'shilishi) UCHUN ALOHIDA ROLLBACK YO'Q — PostgreSQL enum'dan bitta
-- qiymatni o'chirishni QO'LLAB-QUVVATLAMAYDI. Agar 'operator' rolini
-- butunlay olib tashlash kerak bo'lsa, buning yagona yo'li — butun
-- user_role tipini DROP qilib qayta yaratish (bu 001_core_rollback.sql
-- ichida, to'liq teardown paytida sodir bo'ladi).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. BARCHA POLICY'LARNI O'CHIRISH (jadval bo'yicha guruhlangan)
-- ---------------------------------------------------------------------
drop policy if exists "profiles_select" on profiles;
drop policy if exists "profiles_insert_admin" on profiles;
drop policy if exists "profiles_update" on profiles;
drop policy if exists "profiles_delete_admin" on profiles;

drop policy if exists "branches_select" on branches;
drop policy if exists "branches_write" on branches;
drop policy if exists "branches_update" on branches;

drop policy if exists "warehouses_select" on warehouses;
drop policy if exists "warehouses_write" on warehouses;
drop policy if exists "warehouses_update" on warehouses;

drop policy if exists "tills_select" on tills;
drop policy if exists "tills_write" on tills;
drop policy if exists "tills_update" on tills;

drop policy if exists "currencies_select" on currencies;
drop policy if exists "currencies_write" on currencies;

drop policy if exists "exchange_rates_select" on exchange_rates;
drop policy if exists "exchange_rates_write" on exchange_rates;

drop policy if exists "categories_select" on categories;
drop policy if exists "categories_write" on categories;
drop policy if exists "categories_update" on categories;
drop policy if exists "categories_delete" on categories;

drop policy if exists "brands_select" on brands;
drop policy if exists "brands_write" on brands;
drop policy if exists "brands_update" on brands;
drop policy if exists "brands_delete" on brands;

drop policy if exists "products_select" on products;
drop policy if exists "products_write" on products;
drop policy if exists "products_update" on products;
drop policy if exists "products_delete" on products;

drop policy if exists "price_history_select" on product_price_history;

drop policy if exists "channel_prices_select" on product_channel_prices;
drop policy if exists "channel_prices_write" on product_channel_prices;
drop policy if exists "channel_prices_update" on product_channel_prices;

drop policy if exists "alternatives_select" on product_alternatives;
drop policy if exists "alternatives_write" on product_alternatives;

drop policy if exists "bundle_items_select" on bundle_items;
drop policy if exists "bundle_items_write" on bundle_items;
drop policy if exists "bundle_items_delete" on bundle_items;

drop policy if exists "price_requests_select" on price_change_requests;
drop policy if exists "price_requests_insert" on price_change_requests;

drop policy if exists "loyalty_tiers_select" on loyalty_tiers;
drop policy if exists "loyalty_tiers_write" on loyalty_tiers;
drop policy if exists "loyalty_tiers_update" on loyalty_tiers;

drop policy if exists "suppliers_select" on suppliers;
drop policy if exists "suppliers_write" on suppliers;
drop policy if exists "suppliers_update" on suppliers;

drop policy if exists "customers_select" on customers;
drop policy if exists "customers_write" on customers;
drop policy if exists "customers_update" on customers;
drop policy if exists "customers_delete" on customers;

drop policy if exists "settings_select" on company_settings;
drop policy if exists "settings_write" on company_settings;
drop policy if exists "settings_update" on company_settings;

drop policy if exists "discount_limits_select" on role_discount_limits;
drop policy if exists "discount_limits_update" on role_discount_limits;

drop policy if exists "attachments_select" on attachments;
drop policy if exists "attachments_write" on attachments;
drop policy if exists "attachments_delete" on attachments;

drop policy if exists "stock_batches_select" on stock_batches;
drop policy if exists "stock_batches_write" on stock_batches;

drop policy if exists "stock_movements_select" on stock_movements;
drop policy if exists "stock_movements_write" on stock_movements;

drop policy if exists "serials_select" on product_serials;
drop policy if exists "serials_write" on product_serials;
drop policy if exists "serials_update" on product_serials;

drop policy if exists "allocations_select" on channel_stock_allocations;
drop policy if exists "allocations_write" on channel_stock_allocations;
drop policy if exists "allocations_update" on channel_stock_allocations;

drop policy if exists "reservations_select" on stock_reservations;
drop policy if exists "reservations_write" on stock_reservations;

drop policy if exists "wh_stock_select" on warehouse_stock;
drop policy if exists "wh_stock_update" on warehouse_stock;
drop policy if exists "wh_stock_delete" on warehouse_stock;

drop policy if exists "po_select" on purchase_orders;
drop policy if exists "po_write" on purchase_orders;
drop policy if exists "po_update" on purchase_orders;

drop policy if exists "po_items_select" on purchase_order_items;
drop policy if exists "po_items_write" on purchase_order_items;

drop policy if exists "audit_logs_select" on audit_logs;

drop policy if exists "shifts_select" on shifts;
drop policy if exists "shifts_update" on shifts;

drop policy if exists "cash_movements_select" on shift_cash_movements;
drop policy if exists "cash_movements_write" on shift_cash_movements;

drop policy if exists "orders_select" on orders;
drop policy if exists "orders_insert" on orders;
drop policy if exists "orders_update" on orders;

drop policy if exists "order_items_select" on order_items;
drop policy if exists "order_status_history_select" on order_status_history;
drop policy if exists "order_fulfillment_history_select" on order_fulfillment_history;

drop policy if exists "payments_select" on payments;
drop policy if exists "payments_insert" on payments;

drop policy if exists "refunds_select" on refunds;
drop policy if exists "refunds_insert" on refunds;

drop policy if exists "external_order_map_select" on external_order_map;
drop policy if exists "bonus_history_select" on customer_bonus_history;

drop policy if exists "debts_select" on debts;
drop policy if exists "debts_write" on debts;
drop policy if exists "debts_update" on debts;

drop policy if exists "promotions_select" on promotions;
drop policy if exists "promotions_write" on promotions;
drop policy if exists "promotions_update" on promotions;

drop policy if exists "promo_targets_select" on promotion_targets;
drop policy if exists "promo_targets_write" on promotion_targets;

drop policy if exists "promo_usages_select" on promotion_usages;

drop policy if exists "gift_cards_select" on gift_cards;
drop policy if exists "gift_cards_write" on gift_cards;
drop policy if exists "gift_cards_update" on gift_cards;

drop policy if exists "gc_transactions_select" on gift_card_transactions;

drop policy if exists "expense_categories_select" on expense_categories;
drop policy if exists "expense_categories_write" on expense_categories;

drop policy if exists "expenses_select" on expenses;
drop policy if exists "expenses_write" on expenses;
drop policy if exists "expenses_update" on expenses;

drop policy if exists "returns_select" on returns;
drop policy if exists "returns_insert" on returns;

drop policy if exists "defects_select" on defects;
drop policy if exists "defects_insert" on defects;

drop policy if exists "inv_counts_select" on inventory_counts;
drop policy if exists "inv_counts_write" on inventory_counts;
drop policy if exists "inv_counts_update" on inventory_counts;

drop policy if exists "inv_count_items_select" on inventory_count_items;
drop policy if exists "inv_count_items_write" on inventory_count_items;
drop policy if exists "inv_count_items_update" on inventory_count_items;

drop policy if exists "deliveries_select" on deliveries;
drop policy if exists "deliveries_write" on deliveries;
drop policy if exists "deliveries_update" on deliveries;

drop policy if exists "notifications_select" on notifications;
drop policy if exists "notifications_update" on notifications;
drop policy if exists "notifications_write" on notifications;

drop policy if exists "accounting_periods_select" on accounting_periods;
drop policy if exists "accounting_periods_write" on accounting_periods;
drop policy if exists "accounting_periods_update" on accounting_periods;

-- ---------------------------------------------------------------------
-- 2. RLS'NI O'CHIRISH (barcha jadvallarda)
-- ---------------------------------------------------------------------
alter table profiles                  disable row level security;
alter table branches                  disable row level security;
alter table warehouses                disable row level security;
alter table tills                     disable row level security;
alter table currencies                disable row level security;
alter table exchange_rates            disable row level security;
alter table categories                disable row level security;
alter table brands                    disable row level security;
alter table products                  disable row level security;
alter table product_price_history     disable row level security;
alter table product_channel_prices    disable row level security;
alter table product_alternatives      disable row level security;
alter table bundle_items              disable row level security;
alter table price_change_requests     disable row level security;
alter table loyalty_tiers             disable row level security;
alter table suppliers                 disable row level security;
alter table customers                 disable row level security;
alter table company_settings          disable row level security;
alter table role_discount_limits      disable row level security;
alter table attachments               disable row level security;
alter table stock_batches             disable row level security;
alter table stock_movements           disable row level security;
alter table product_serials           disable row level security;
alter table channel_stock_allocations disable row level security;
alter table stock_reservations        disable row level security;
alter table warehouse_stock           disable row level security;
alter table purchase_orders           disable row level security;
alter table purchase_order_items      disable row level security;
alter table audit_logs                disable row level security;
alter table debts                     disable row level security;
alter table shifts                    disable row level security;
alter table shift_cash_movements      disable row level security;
alter table orders                    disable row level security;
alter table order_items               disable row level security;
alter table order_status_history      disable row level security;
alter table order_fulfillment_history disable row level security;
alter table payments                  disable row level security;
alter table refunds                   disable row level security;
alter table external_order_map        disable row level security;
alter table customer_bonus_history    disable row level security;
alter table promotions                disable row level security;
alter table promotion_targets         disable row level security;
alter table promotion_usages          disable row level security;
alter table gift_cards                disable row level security;
alter table gift_card_transactions    disable row level security;
alter table expense_categories        disable row level security;
alter table expenses                  disable row level security;
alter table returns                   disable row level security;
alter table defects                   disable row level security;
alter table inventory_counts          disable row level security;
alter table inventory_count_items     disable row level security;
alter table deliveries                disable row level security;
alter table notifications             disable row level security;
alter table accounting_periods        disable row level security;

-- ---------------------------------------------------------------------
-- 3. AVTORIZATSIYA TRIGGERLARINI O'CHIRISH (funksiyalardan OLDIN)
-- ---------------------------------------------------------------------
drop trigger if exists trg_guard_role_based_order_creation on orders;
drop trigger if exists trg_guard_operator_fulfillment on orders;

-- ---------------------------------------------------------------------
-- 4. FUNKSIYALARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop function if exists guard_role_based_order_creation();
drop function if exists guard_operator_fulfillment_transition();

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- - Barcha 007-da yaratilgan policy va trigger/funksiyalar o'chirildi.
-- - RLS o'chirilgani uchun bu bosqichdan keyin jadvallar RLS'siz holatda
--   qoladi (001-006 darajasiga qaytadi).
-- - 'operator' enum qiymati SAQLANIB QOLADI (Postgres cheklovi) — buni
--   olib tashlash uchun 001_core_rollback.sql'da butun user_role tipi
--   qayta yaratiladi.
-- - Bu fayldan keyin hech qanday jadval yoki ustun o'chirilmadi — faqat
--   xavfsizlik qatlami olib tashlandi. Ma'lumotlar butunligi buzilmadi.
-- =====================================================================
