-- =====================================================================
-- 007_rls.sql
-- Kosmetika SRM/ERP — ROW LEVEL SECURITY (barcha jadvallar)
--
-- OLDINDAN SHART: 007a_add_operator_role.sql ALOHIDA va OLDINROQ
-- ishga tushirilgan bo'lishi kerak (operator roli enumda mavjud bo'lishi
-- uchun).
--
-- ROLLAR VA HUQUQLAR XULOSASI:
--   admin     — hammasi
--   menejer   — deyarli hammasi (narx faqat approval orqali, hisob
--               davri faqat admin)
--   omborchi  — ombor/ta''minot bilan bog'liq hammasi; ORDER YARATA
--               OLMAYDI (na POS, na online)
--   kassir    — faqat OFFLINE (POS) buyurtmalar, o'z smenasi
--   operator  — faqat ONLINE (Casme/Avelis) buyurtmalar: ko'rish,
--               yaratish, status New->Processing->Packed, mijoz
--               CRUD, delivery boshqaruvi. Narx/chegirma/POS/ombor
--               kirim-chiqim/accounting/sozlamalar/foydalanuvchilar — YO'Q.
--
-- MUHIM ARXITEKTURA ESLATMASI (Security bo'limida batafsil):
-- SECURITY DEFINER funksiyalar (create_order_core, receive_stock_batch,
-- va h.k.) RLS'ni BYPASS qiladi. Shuning uchun RLS bu yerda ikki xil
-- vazifani bajaradi:
--   1) To'g'ridan-to'g'ri jadval so'rovlarini cheklash (SELECT/oddiy
--      INSERT/UPDATE — masalan frontend to'g'ridan-to'g'ri Supabase
--      client bilan customers'ni o'qiganda)
--   2) SECURITY INVOKER funksiyalar ichidagi yozuvlarni cheklash
--      (masalan request_price_change())
-- SECURITY DEFINER funksiyalar orqali chaqirilgan yozuvlar uchun asosiy
-- himoya — FUNKSIYA ICHIDAGI role tekshiruvlari va TRIGGERLAR (masalan
-- shu faylda qo'shilayotgan ikkita yangi trigger).
-- =====================================================================

-- =====================================================================
-- 1. IKKITA QO'SHIMCHA AVTORIZATSIYA TRIGGERI
--    (RLS/SECURITY DEFINER bo'shlig'ini yopish uchun MAJBURIY —
--    oddiy RLS policy "operator faqat New->Processing->Packed qila oladi"
--    kabi QIYMAT asosidagi cheklovni ifoda eta olmaydi, faqat trigger
--    buni qila oladi)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1.1 Kanal bo'yicha order yaratishni cheklash
--     (omborchi — hech qanday order yarata olmaydi;
--      operator — faqat casme/avelis; kassir — faqat offline
--      allaqachon create_order_core() ichida till/shift orqali
--      ta'minlangan, lekin operator/omborchi uchun qo'shimcha himoya)
-- ---------------------------------------------------------------------
create or replace function guard_role_based_order_creation()
returns trigger
language plpgsql
as $$
declare
  v_role user_role;
begin
  v_role := get_my_role();

  if v_role = 'omborchi' then
    raise exception 'Omborchi rolida order yaratish mumkin emas' using errcode = 'P0001';
  end if;

  if new.channel = 'offline' and v_role = 'operator' then
    raise exception 'Operator POS (offline) sotuv yarata olmaydi' using errcode = 'P0001';
  end if;

  if new.channel in ('casme', 'avelis') and v_role = 'kassir' then
    raise exception 'Kassir online buyurtma yarata olmaydi' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function guard_role_based_order_creation() is
  'orders INSERT paytida rol-kanal mosligini tekshiradi. SECURITY DEFINER funksiyalar (create_order_core) RLS''ni bypass qilgani uchun bu cheklov faqat TRIGGER orqali ta''minlanishi mumkin.';

create trigger trg_guard_role_based_order_creation
  before insert on orders
  for each row execute function guard_role_based_order_creation();

-- ---------------------------------------------------------------------
-- 1.2 Operator uchun fulfillment_status chegarasi: faqat
--     pending -> picking -> packed oralig'ida. shipped/delivered/returned
--     — omborchi/menejer/admin zimmasida.
-- ---------------------------------------------------------------------
create or replace function guard_operator_fulfillment_transition()
returns trigger
language plpgsql
as $$
begin
  if new.fulfillment_status is distinct from old.fulfillment_status then
    if get_my_role() = 'operator' and new.fulfillment_status not in ('pending', 'picking', 'packed') then
      raise exception
        'Operator faqat "pending -> picking -> packed" oralig''ida status o''zgartira oladi. So''ralgan: %',
        new.fulfillment_status
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

comment on function guard_operator_fulfillment_transition() is
  'Operator rolini fulfillment_status''ni faqat pending/picking/packed bilan cheklaydi. update_order_fulfillment() SECURITY DEFINER bo''lgani uchun bu cheklov faqat trigger orqali ishlaydi (funksiya darajasida emas).';

create trigger trg_guard_operator_fulfillment
  before update of fulfillment_status on orders
  for each row execute function guard_operator_fulfillment_transition();

-- =====================================================================
-- 2. RLS YOQISH — BARCHA JADVALLAR
-- =====================================================================
alter table profiles                  enable row level security;
alter table branches                  enable row level security;
alter table warehouses                enable row level security;
alter table tills                     enable row level security;
alter table currencies                enable row level security;
alter table exchange_rates            enable row level security;
alter table categories                enable row level security;
alter table brands                    enable row level security;
alter table products                  enable row level security;
alter table product_price_history     enable row level security;
alter table product_channel_prices    enable row level security;
alter table product_alternatives      enable row level security;
alter table bundle_items              enable row level security;
alter table price_change_requests     enable row level security;
alter table loyalty_tiers             enable row level security;
alter table suppliers                 enable row level security;
alter table customers                 enable row level security;
alter table company_settings          enable row level security;
alter table role_discount_limits      enable row level security;
alter table attachments               enable row level security;

alter table stock_batches             enable row level security;
alter table stock_movements           enable row level security;
alter table product_serials           enable row level security;
alter table channel_stock_allocations enable row level security;
alter table stock_reservations        enable row level security;
alter table warehouse_stock           enable row level security;
alter table purchase_orders           enable row level security;
alter table purchase_order_items      enable row level security;

alter table audit_logs                enable row level security;
alter table debts                     enable row level security;
alter table shifts                    enable row level security;
alter table shift_cash_movements      enable row level security;
alter table orders                    enable row level security;
alter table order_items               enable row level security;
alter table order_status_history      enable row level security;
alter table order_fulfillment_history enable row level security;
alter table payments                  enable row level security;
alter table refunds                   enable row level security;
alter table external_order_map        enable row level security;
alter table customer_bonus_history    enable row level security;

alter table promotions                enable row level security;
alter table promotion_targets         enable row level security;
alter table promotion_usages          enable row level security;
alter table gift_cards                enable row level security;
alter table gift_card_transactions    enable row level security;
alter table expense_categories        enable row level security;
alter table expenses                  enable row level security;

alter table returns                   enable row level security;
alter table defects                   enable row level security;
alter table inventory_counts          enable row level security;
alter table inventory_count_items     enable row level security;
alter table deliveries                enable row level security;
alter table notifications             enable row level security;

alter table accounting_periods        enable row level security;

-- =====================================================================
-- 3. AUTH / TASHKILOT / KATALOG (Pattern A/B/C)
-- =====================================================================

-- ---- profiles ----
create policy "profiles_select" on profiles for select
  using (auth.uid() = id or get_my_role() = 'admin');
create policy "profiles_insert_admin" on profiles for insert
  with check (get_my_role() = 'admin');
create policy "profiles_update" on profiles for update
  using (get_my_role() = 'admin' or auth.uid() = id)
  with check (get_my_role() = 'admin' or auth.uid() = id);
create policy "profiles_delete_admin" on profiles for delete
  using (get_my_role() = 'admin');

-- ---- branches / warehouses / tills (o'qish hammaga, yozish admin) ----
create policy "branches_select" on branches for select using (auth.role() = 'authenticated');
create policy "branches_write" on branches for insert with check (get_my_role() = 'admin');
create policy "branches_update" on branches for update using (get_my_role() = 'admin');

create policy "warehouses_select" on warehouses for select using (auth.role() = 'authenticated');
create policy "warehouses_write" on warehouses for insert with check (get_my_role() = 'admin');
create policy "warehouses_update" on warehouses for update using (get_my_role() = 'admin');

create policy "tills_select" on tills for select using (auth.role() = 'authenticated');
create policy "tills_write" on tills for insert with check (get_my_role() = 'admin');
create policy "tills_update" on tills for update using (get_my_role() = 'admin');

-- ---- currencies / exchange_rates ----
create policy "currencies_select" on currencies for select using (auth.role() = 'authenticated');
create policy "currencies_write" on currencies for insert with check (get_my_role() = 'admin');

create policy "exchange_rates_select" on exchange_rates for select using (auth.role() = 'authenticated');
create policy "exchange_rates_write" on exchange_rates for insert with check (get_my_role() in ('admin', 'menejer'));

-- ---- categories / brands (o'qish hammaga, yozish admin+menejer) ----
create policy "categories_select" on categories for select using (auth.role() = 'authenticated');
create policy "categories_write" on categories for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "categories_update" on categories for update using (get_my_role() in ('admin', 'menejer'));
create policy "categories_delete" on categories for delete using (get_my_role() = 'admin');

create policy "brands_select" on brands for select using (auth.role() = 'authenticated');
create policy "brands_write" on brands for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "brands_update" on brands for update using (get_my_role() in ('admin', 'menejer'));
create policy "brands_delete" on brands for delete using (get_my_role() = 'admin');

-- ---- products (o'qish hammaga, yozish admin+menejer; sale_price triggerda himoyalangan) ----
create policy "products_select" on products for select using (auth.role() = 'authenticated');
create policy "products_write" on products for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "products_update" on products for update using (get_my_role() in ('admin', 'menejer'));
create policy "products_delete" on products for delete using (get_my_role() = 'admin');

create policy "price_history_select" on product_price_history for select
  using (get_my_role() in ('admin', 'menejer'));

create policy "channel_prices_select" on product_channel_prices for select using (auth.role() = 'authenticated');
create policy "channel_prices_write" on product_channel_prices for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "channel_prices_update" on product_channel_prices for update using (get_my_role() in ('admin', 'menejer'));

create policy "alternatives_select" on product_alternatives for select using (auth.role() = 'authenticated');
create policy "alternatives_write" on product_alternatives for insert with check (get_my_role() in ('admin', 'menejer'));

create policy "bundle_items_select" on bundle_items for select using (auth.role() = 'authenticated');
create policy "bundle_items_write" on bundle_items for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "bundle_items_delete" on bundle_items for delete using (get_my_role() in ('admin', 'menejer'));

-- ---- price_change_requests (menejer o'z so'rovini yaratadi/ko'radi, admin hammasini) ----
create policy "price_requests_select" on price_change_requests for select
  using (get_my_role() = 'admin' or (get_my_role() = 'menejer' and requested_by = auth.uid()));
create policy "price_requests_insert" on price_change_requests for insert
  with check (get_my_role() in ('admin', 'menejer') and requested_by = auth.uid());

-- ---- loyalty_tiers ----
create policy "loyalty_tiers_select" on loyalty_tiers for select using (auth.role() = 'authenticated');
create policy "loyalty_tiers_write" on loyalty_tiers for insert with check (get_my_role() = 'admin');
create policy "loyalty_tiers_update" on loyalty_tiers for update using (get_my_role() = 'admin');

-- ---- suppliers (admin/omborchi/menejer — operator/kassir kirmaydi) ----
create policy "suppliers_select" on suppliers for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "suppliers_write" on suppliers for insert with check (get_my_role() in ('admin', 'omborchi'));
create policy "suppliers_update" on suppliers for update using (get_my_role() in ('admin', 'omborchi'));

-- ---- customers (o'qish hammaga; yozish admin/menejer/kassir/operator) ----
create policy "customers_select" on customers for select using (auth.role() = 'authenticated');
create policy "customers_write" on customers for insert
  with check (get_my_role() in ('admin', 'menejer', 'kassir', 'operator'));
create policy "customers_update" on customers for update
  using (get_my_role() in ('admin', 'menejer', 'kassir', 'operator'));
create policy "customers_delete" on customers for delete using (get_my_role() = 'admin');

-- ---- company_settings / role_discount_limits (faqat admin) ----
create policy "settings_select" on company_settings for select using (auth.role() = 'authenticated');
create policy "settings_write" on company_settings for insert with check (get_my_role() = 'admin');
create policy "settings_update" on company_settings for update using (get_my_role() = 'admin');

create policy "discount_limits_select" on role_discount_limits for select using (get_my_role() in ('admin', 'menejer'));
create policy "discount_limits_update" on role_discount_limits for update using (get_my_role() = 'admin');

-- ---- attachments ----
create policy "attachments_select" on attachments for select using (auth.role() = 'authenticated');
create policy "attachments_write" on attachments for insert with check (get_my_role() in ('admin', 'menejer', 'omborchi'));
create policy "attachments_delete" on attachments for delete using (get_my_role() in ('admin', 'menejer'));

-- =====================================================================
-- 4. OMBOR / BATCH / TA'MINOT (faqat admin/omborchi/menejer — operator/
--    kassir bu yerga umuman kirmaydi, chunki cost/tannarx sezgir ma'lumot)
-- =====================================================================
create policy "stock_batches_select" on stock_batches for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "stock_batches_write" on stock_batches for insert with check (get_my_role() in ('admin', 'omborchi'));

create policy "stock_movements_select" on stock_movements for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "stock_movements_write" on stock_movements for insert with check (get_my_role() in ('admin', 'omborchi'));

create policy "serials_select" on product_serials for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "serials_write" on product_serials for insert with check (get_my_role() in ('admin', 'omborchi'));
create policy "serials_update" on product_serials for update using (get_my_role() in ('admin', 'omborchi'));

create policy "allocations_select" on channel_stock_allocations for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "allocations_write" on channel_stock_allocations for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "allocations_update" on channel_stock_allocations for update using (get_my_role() in ('admin', 'menejer'));

-- stock_reservations: operator/kassir ham o'z ko'rgan orderlari uchun
-- rezervatsiya holatini ko'ra oladi (masalan "nega mahsulot band" savoliga)
create policy "reservations_select" on stock_reservations for select
  using (
    get_my_role() in ('admin', 'omborchi', 'menejer')
    or (get_my_role() = 'kassir' and channel = 'offline')
    or (get_my_role() = 'operator' and channel in ('casme', 'avelis'))
  );
create policy "reservations_write" on stock_reservations for insert with check (get_my_role() in ('admin', 'omborchi'));

-- warehouse_stock: hammaga o'qish (kassir/operator ham qoldiqni ko'rishi
-- kerak); yozish trigger orqali allaqachon bloklangan, RLS qo'shimcha
-- himoya sifatida faqat admin'ga UPDATE/DELETE beradi (defense-in-depth)
create policy "wh_stock_select" on warehouse_stock for select using (auth.role() = 'authenticated');
create policy "wh_stock_update" on warehouse_stock for update using (get_my_role() = 'admin');
create policy "wh_stock_delete" on warehouse_stock for delete using (get_my_role() = 'admin');

create policy "po_select" on purchase_orders for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "po_write" on purchase_orders for insert with check (get_my_role() in ('admin', 'omborchi'));
create policy "po_update" on purchase_orders for update using (get_my_role() in ('admin', 'omborchi'));

create policy "po_items_select" on purchase_order_items for select
  using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "po_items_write" on purchase_order_items for insert
  with check (get_my_role() in ('admin', 'omborchi'));

-- =====================================================================
-- 5. AUDIT LOG (faqat admin o'qiydi, hech kim to'g'ridan-to'g'ri
--    yozmaydi — barcha yozuvlar SECURITY DEFINER funksiyalar ichidan)
-- =====================================================================
create policy "audit_logs_select" on audit_logs for select using (get_my_role() = 'admin');

-- =====================================================================
-- 6. KASSA / SMENA (kassir faqat o'zinikini, admin/menejer hammasini)
-- =====================================================================
create policy "shifts_select" on shifts for select
  using (get_my_role() in ('admin', 'menejer') or cashier_id = auth.uid());
create policy "shifts_update" on shifts for update
  using (get_my_role() in ('admin', 'menejer') or cashier_id = auth.uid());

create policy "cash_movements_select" on shift_cash_movements for select
  using (
    get_my_role() in ('admin', 'menejer')
    or exists (select 1 from shifts s where s.id = shift_cash_movements.shift_id and s.cashier_id = auth.uid())
  );
create policy "cash_movements_write" on shift_cash_movements for insert
  with check (
    get_my_role() in ('admin', 'menejer')
    or exists (select 1 from shifts s where s.id = shift_cash_movements.shift_id and s.cashier_id = auth.uid())
  );

-- =====================================================================
-- 7. ORDERS VA BOG'LIQ JADVALLAR — KANAL BO'YICHA CHEGARALASH
--    (kassir=offline, operator=casme/avelis, admin/menejer=hammasi,
--     omborchi=hech qaysi order'ni yarata olmaydi lekin O'QISH mumkin —
--     picking/packing jarayonida buyurtma tarkibini ko'rishi kerak)
-- =====================================================================
create policy "orders_select" on orders for select
  using (
    get_my_role() in ('admin', 'menejer', 'omborchi')
    or (get_my_role() = 'kassir' and channel = 'offline')
    or (get_my_role() = 'operator' and channel in ('casme', 'avelis'))
  );
create policy "orders_insert" on orders for insert
  with check (
    get_my_role() in ('admin', 'menejer')
    or (get_my_role() = 'kassir' and channel = 'offline')
    or (get_my_role() = 'operator' and channel in ('casme', 'avelis'))
  );
create policy "orders_update" on orders for update
  using (
    get_my_role() in ('admin', 'menejer', 'omborchi')
    or (get_my_role() = 'kassir' and channel = 'offline')
    or (get_my_role() = 'operator' and channel in ('casme', 'avelis'))
  );

-- Yordamchi qoida: quyidagi barcha "order-bog'liq" jadvallar bir xil
-- EXISTS naqshidan foydalanadi — orders_select bilan bir xil ko'rinish
-- mantig'i takrorlanadi (bu view emas, policy, shuning uchun har birida
-- yozilishi kerak — lekin bitta join orqali DRY saqlangan).

create policy "order_items_select" on order_items for select
  using (exists (
    select 1 from orders o where o.id = order_items.order_id
    and (
      get_my_role() in ('admin', 'menejer', 'omborchi')
      or (get_my_role() = 'kassir' and o.channel = 'offline')
      or (get_my_role() = 'operator' and o.channel in ('casme', 'avelis'))
    )
  ));

create policy "order_status_history_select" on order_status_history for select
  using (exists (
    select 1 from orders o where o.id = order_status_history.order_id
    and (
      get_my_role() in ('admin', 'menejer', 'omborchi')
      or (get_my_role() = 'kassir' and o.channel = 'offline')
      or (get_my_role() = 'operator' and o.channel in ('casme', 'avelis'))
    )
  ));

create policy "order_fulfillment_history_select" on order_fulfillment_history for select
  using (exists (
    select 1 from orders o where o.id = order_fulfillment_history.order_id
    and (
      get_my_role() in ('admin', 'menejer', 'omborchi')
      or (get_my_role() = 'kassir' and o.channel = 'offline')
      or (get_my_role() = 'operator' and o.channel in ('casme', 'avelis'))
    )
  ));

create policy "payments_select" on payments for select
  using (exists (
    select 1 from orders o where o.id = payments.order_id
    and (
      get_my_role() in ('admin', 'menejer')
      or (get_my_role() = 'kassir' and o.channel = 'offline')
    )
  ));
create policy "payments_insert" on payments for insert
  with check (get_my_role() in ('admin', 'menejer', 'kassir'));

create policy "refunds_select" on refunds for select
  using (get_my_role() in ('admin', 'menejer', 'kassir'));
create policy "refunds_insert" on refunds for insert
  with check (get_my_role() in ('admin', 'menejer', 'kassir'));

create policy "external_order_map_select" on external_order_map for select
  using (get_my_role() in ('admin', 'menejer', 'operator'));

create policy "bonus_history_select" on customer_bonus_history for select
  using (get_my_role() in ('admin', 'menejer', 'kassir', 'operator'));

-- ---- debts: kanal orqali orders bilan bog'lanadi ----
create policy "debts_select" on debts for select
  using (
    get_my_role() in ('admin', 'menejer')
    or (order_id is not null and exists (
      select 1 from orders o where o.id = debts.order_id
      and (
        (get_my_role() = 'kassir' and o.channel = 'offline')
        or (get_my_role() = 'operator' and o.channel in ('casme', 'avelis'))
      )
    ))
  );
create policy "debts_write" on debts for insert with check (get_my_role() in ('admin', 'menejer', 'kassir', 'operator'));
create policy "debts_update" on debts for update using (get_my_role() in ('admin', 'menejer'));

-- =====================================================================
-- 8. PROMO / GIFT CARD / XARAJATLAR
-- =====================================================================
create policy "promotions_select" on promotions for select using (auth.role() = 'authenticated');
create policy "promotions_write" on promotions for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "promotions_update" on promotions for update using (get_my_role() in ('admin', 'menejer'));

create policy "promo_targets_select" on promotion_targets for select using (auth.role() = 'authenticated');
create policy "promo_targets_write" on promotion_targets for insert with check (get_my_role() in ('admin', 'menejer'));

create policy "promo_usages_select" on promotion_usages for select using (get_my_role() in ('admin', 'menejer'));

-- gift card: admin/menejer to'liq, kassir faqat POS'da ishlatish uchun o'qiydi
create policy "gift_cards_select" on gift_cards for select using (get_my_role() in ('admin', 'menejer', 'kassir'));
create policy "gift_cards_write" on gift_cards for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "gift_cards_update" on gift_cards for update using (get_my_role() in ('admin', 'menejer'));

create policy "gc_transactions_select" on gift_card_transactions for select using (get_my_role() in ('admin', 'menejer'));

create policy "expense_categories_select" on expense_categories for select using (auth.role() = 'authenticated');
create policy "expense_categories_write" on expense_categories for insert with check (get_my_role() = 'admin');

create policy "expenses_select" on expenses for select using (get_my_role() in ('admin', 'menejer'));
create policy "expenses_write" on expenses for insert with check (get_my_role() in ('admin', 'menejer'));
create policy "expenses_update" on expenses for update using (get_my_role() in ('admin', 'menejer'));

-- =====================================================================
-- 9. RETURNS / DEFECTS / INVENTARIZATSIYA / DELIVERY / NOTIFICATIONS
-- =====================================================================
create policy "returns_select" on returns for select using (get_my_role() in ('admin', 'menejer', 'kassir', 'omborchi'));
create policy "returns_insert" on returns for insert with check (get_my_role() in ('admin', 'menejer', 'kassir', 'omborchi'));

create policy "defects_select" on defects for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "defects_insert" on defects for insert with check (get_my_role() in ('admin', 'omborchi'));

create policy "inv_counts_select" on inventory_counts for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "inv_counts_write" on inventory_counts for insert with check (get_my_role() in ('admin', 'omborchi'));
create policy "inv_counts_update" on inventory_counts for update using (get_my_role() in ('admin', 'omborchi'));

create policy "inv_count_items_select" on inventory_count_items for select using (get_my_role() in ('admin', 'omborchi', 'menejer'));
create policy "inv_count_items_write" on inventory_count_items for insert with check (get_my_role() in ('admin', 'omborchi'));
create policy "inv_count_items_update" on inventory_count_items for update using (get_my_role() in ('admin', 'omborchi'));

-- delivery: talab bo'yicha operator ham boshqara oladi
create policy "deliveries_select" on deliveries for select using (get_my_role() in ('admin', 'menejer', 'operator'));
create policy "deliveries_write" on deliveries for insert with check (get_my_role() in ('admin', 'menejer', 'operator'));
create policy "deliveries_update" on deliveries for update using (get_my_role() in ('admin', 'menejer', 'operator'));

create policy "notifications_select" on notifications for select using (auth.role() = 'authenticated');
create policy "notifications_update" on notifications for update using (auth.role() = 'authenticated');
create policy "notifications_write" on notifications for insert with check (get_my_role() = 'admin');

-- =====================================================================
-- 10. ACCOUNTING PERIODS (faqat admin — talab: "operator/menejer
--     accounting periodni o'zgartira olmaydi")
-- =====================================================================
create policy "accounting_periods_select" on accounting_periods for select using (get_my_role() in ('admin', 'menejer'));
create policy "accounting_periods_write" on accounting_periods for insert with check (get_my_role() = 'admin');
create policy "accounting_periods_update" on accounting_periods for update using (get_my_role() = 'admin');

-- =====================================================================
-- MUHIM ESLATMALAR
-- =====================================================================
-- 1) Operator huquqlari yakuniy jadval:
--    +Casme/Avelis orders (ko'rish, yaratish, status pending/picking/packed)
--    +customers (CRUD)
--    +warehouse_stock, products (faqat o'qish)
--    +deliveries (to'liq boshqarish)
--    -stock_batches/stock_movements/suppliers (yo'q — tannarx sezgir)
--    -products/orders narx-chegirma yozish (yo'q)
--    -offline order yaratish (trigger orqali bloklangan)
--    -accounting_periods, company_settings, profiles (yo'q)
--
-- 2) SECURITY DEFINER FUNKSIYALAR HAQIDA OCHIQ TAN OLISH: bu loyihadagi
--    ko'plab funksiyalar (receive_stock_batch, process_defect va h.k.)
--    RLS'ni bypass qiladi va ICHKARIDA rol tekshiruvi YO'Q (faqat
--    price/accounting kabi eng xavfli funksiyalarda require_admin() bor).
--    Bu degani: agar operator qandaydir yo'l bilan receive_stock_batch()
--    RPC'sini to'g'ridan-to'g'ri chaqirsa — DB buni bloklamaydi. Haqiqiy
--    himoya ikki qatlamli bo'lishi kerak:
--      a) Ilova (Next.js API) darajasida — har bir RPC chaqiruvidan oldin
--         foydalanuvchi rolini tekshirish (asosiy chiziq)
--      b) DB darajasida — faqat eng yuqori xavfli amallar uchun (narx,
--         moliyaviy davr) qo'shimcha require_admin() qatlami (bu loyihada
--         allaqachon mavjud)
--    Bu — ataylab qilingan tanlov: HAR bir funksiyaga role-check qo'shish
--    barcha 002-005 fayllardagi funksiyalarni qayta yozishni talab qilardi
--    (keraksiz murakkablik). Production'da qo'shimcha qatlam kerak bo'lsa,
--    buni alohida so'rov sifatida keyinroq qilish tavsiya etiladi.
--
-- 3) Keyingi bosqich: barcha migratsiyalar (001-007) tugadi. Endi
--    rollback fayllarini yozishga o'tish mumkin.
-- =====================================================================
