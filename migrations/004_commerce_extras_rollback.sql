-- =====================================================================
-- 004_commerce_extras_rollback.sql
-- 004_commerce_extras.sql'ni BEKOR QILISH
-- Tartib: view -> funksiya (create_order_core'ni 003-versiyaga
--         QAYTARISH) -> jadval -> tip
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. VIEW'LARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop view if exists v_cash_flow_daily;
drop view if exists v_order_profit;

-- ---------------------------------------------------------------------
-- 2. 004-DA QO'SHILGAN FUNKSIYALARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop function if exists apply_promotion(text, uuid, order_channel, uuid, uuid, boolean, uuid);
drop function if exists redeem_gift_card(text, numeric, uuid);

-- ---------------------------------------------------------------------
-- 2.1 create_pos_sale() / create_online_order() / create_order_core()
--     NI 003-DAGI ASL HOLATIGA QAYTARISH (promo_code/gift_card
--     parametrlarisiz)
-- ---------------------------------------------------------------------
create or replace function create_order_core(
  p_channel               order_channel,
  p_items                 jsonb,
  p_payments              jsonb    default '[]'::jsonb,
  p_customer_id           uuid     default null,
  p_discount_percent      numeric  default 0,
  p_discount_amount       numeric  default 0,
  p_till_id               uuid     default null,
  p_shift_id              uuid     default null,
  p_cashier_id            uuid     default null,
  p_client_generated_id   uuid     default null,
  p_external_order_id     text     default null,
  p_raw_webhook_payload   jsonb    default null,
  p_immediate_fulfillment boolean  default true,
  p_delivery_address      text     default null,
  p_comment               text     default null
)
returns table (
  out_order_id       uuid,
  out_order_number   text,
  out_total_amount   numeric,
  out_debt_amount    numeric,
  out_payment_status payment_status
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id       uuid;
  v_order_number   text;
  v_warehouse_id   uuid;
  v_total          numeric(12,2) := 0;
  v_role           user_role;
  v_max_discount   numeric(5,2);
  v_paid_total     numeric(12,2) := 0;
  v_debt           numeric(12,2);
  v_payment_status payment_status;
  v_status         order_status;
  v_fulfillment    fulfillment_status;
  v_existing_id    uuid;
  v_shift          record;
  item             jsonb;
  pay              jsonb;
  v_product_id     uuid;
  v_qty            numeric(12,2);
  v_price          numeric(12,2);
  v_item_id        uuid;
  v_line_cost      numeric(12,2);
  v_is_bundle      boolean;
  comp             record;
begin
  if p_client_generated_id is not null then
    select id into v_existing_id from orders where client_generated_id = p_client_generated_id;
    if v_existing_id is not null then
      return query
        select o.id, o.order_number, o.total_amount, o.debt_amount, o.payment_status
        from orders o where o.id = v_existing_id;
      return;
    end if;
  end if;

  if p_external_order_id is not null then
    select order_id into v_existing_id
      from external_order_map
      where channel = p_channel and external_order_id = p_external_order_id;
    if v_existing_id is not null then
      return query
        select o.id, o.order_number, o.total_amount, o.debt_amount, o.payment_status
        from orders o where o.id = v_existing_id;
      return;
    end if;
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Buyurtma uchun kamida bitta mahsulot kerak';
  end if;

  if p_discount_percent > 0 then
    if p_cashier_id is null then
      raise exception 'Chegirma berish uchun foydalanuvchi (cashier_id) aniqlanishi kerak';
    end if;
    select role into v_role from profiles where id = p_cashier_id;
    select max_discount_percent into v_max_discount from role_discount_limits where role = v_role;
    if v_max_discount is not null and p_discount_percent > v_max_discount then
      raise exception 'Chegirma limiti oshib ketdi. Rol: %, maksimal: %%%, so''ralgan: %%%',
        v_role, v_max_discount, p_discount_percent
        using errcode = 'P0001';
    end if;
  end if;

  if p_channel = 'offline' then
    if p_till_id is null or p_shift_id is null or p_cashier_id is null then
      raise exception 'Offline sotuv uchun till_id, shift_id va cashier_id majburiy';
    end if;

    select * into v_shift from shifts where id = p_shift_id for update;
    if v_shift is null or v_shift.status <> 'open' then
      raise exception 'Smena topilmadi yoki yopiq: %', p_shift_id;
    end if;
    if v_shift.till_id <> p_till_id or v_shift.cashier_id <> p_cashier_id then
      raise exception 'Smena, kassa va kassir mos kelmayapti';
    end if;

    select w.id into v_warehouse_id
      from warehouses w join tills t on t.branch_id = w.branch_id
      where t.id = p_till_id limit 1;
  else
    select id into v_warehouse_id from warehouses where is_active limit 1;
  end if;

  if v_warehouse_id is null then
    raise exception 'Ombor aniqlanmadi';
  end if;

  v_status      := case when p_immediate_fulfillment then 'completed' else 'new' end;
  v_fulfillment := case when p_immediate_fulfillment then 'delivered' else 'pending' end;

  insert into orders (
    channel, customer_id, warehouse_id, till_id, shift_id, cashier_id,
    status, fulfillment_status, discount_percent, discount_amount,
    client_generated_id, external_order_id, delivery_address, comment, created_by
  ) values (
    p_channel, p_customer_id, v_warehouse_id, p_till_id, p_shift_id, p_cashier_id,
    v_status, v_fulfillment, coalesce(p_discount_percent, 0), coalesce(p_discount_amount, 0),
    p_client_generated_id, p_external_order_id, p_delivery_address, p_comment, p_cashier_id
  )
  returning id, order_number into v_order_id, v_order_number;

  for item in
    select value from jsonb_array_elements(p_items) as value order by (value->>'product_id')
  loop
    v_product_id := (item->>'product_id')::uuid;
    v_qty        := (item->>'quantity')::numeric;

    if v_qty is null or v_qty <= 0 then
      raise exception 'Mahsulot % uchun miqdor noto''g''ri', v_product_id;
    end if;

    select is_bundle into v_is_bundle from products where id = v_product_id and is_active and deleted_at is null;
    if not found then
      raise exception 'Mahsulot topilmadi yoki faol emas: %', v_product_id;
    end if;

    select coalesce(
      (select price from product_channel_prices where product_id = v_product_id and channel = p_channel),
      (select sale_price from products where id = v_product_id)
    ) into v_price;

    insert into order_items (order_id, product_id, quantity, price, cost_price)
    values (v_order_id, v_product_id, v_qty, v_price, (select cost_price from products where id = v_product_id))
    returning id into v_item_id;

    v_total := v_total + (v_qty * v_price);

    if p_immediate_fulfillment then
      if v_is_bundle then
        for comp in
          select component_product_id, quantity from bundle_items
          where bundle_product_id = v_product_id order by component_product_id
        loop
          perform consume_stock_fifo_fefo(comp.component_product_id, v_warehouse_id, comp.quantity * v_qty,
            'sotuv', v_order_id, p_cashier_id);
        end loop;
      else
        v_line_cost := consume_stock_fifo_fefo(v_product_id, v_warehouse_id, v_qty, 'sotuv', v_order_id, p_cashier_id);
        update order_items set cost_price = round(v_line_cost / v_qty, 2) where id = v_item_id;
      end if;
    else
      perform reserve_stock(v_product_id, v_warehouse_id, p_channel, v_order_id, v_qty, null);
    end if;
  end loop;

  v_total := greatest(
    v_total - coalesce(p_discount_amount, 0) - (v_total * coalesce(p_discount_percent, 0) / 100),
    0
  );

  for pay in select * from jsonb_array_elements(p_payments) loop
    insert into payments (order_id, amount, payment_type, received_by)
    values (v_order_id, (pay->>'amount')::numeric, (pay->>'payment_type')::payment_type, p_cashier_id);
    v_paid_total := v_paid_total + (pay->>'amount')::numeric;
  end loop;

  v_debt := greatest(v_total - v_paid_total, 0);
  v_payment_status := case
    when v_paid_total <= 0 then 'unpaid'
    when v_debt > 0 then 'partial'
    else 'paid'
  end;

  update orders
    set total_amount = v_total, paid_amount = v_paid_total, debt_amount = v_debt, payment_status = v_payment_status
    where id = v_order_id;

  if v_debt > 0 then
    if p_customer_id is null then
      raise exception 'Qarzga sotish uchun mijoz tanlanishi shart (debt: %)', v_debt;
    end if;
    insert into debts (party_type, customer_id, direction, amount, order_id)
    values ('customer', p_customer_id, 'bizga_qarz', v_debt, v_order_id);
    update customers set total_debt = total_debt + v_debt where id = p_customer_id;
  end if;

  if p_external_order_id is not null then
    insert into external_order_map (channel, external_order_id, order_id, raw_payload)
    values (p_channel, p_external_order_id, v_order_id, p_raw_webhook_payload);
  end if;

  insert into order_status_history (order_id, old_status, new_status, changed_by)
  values (v_order_id, null, v_status, p_cashier_id);
  insert into order_fulfillment_history (order_id, old_status, new_status, changed_by)
  values (v_order_id, null, v_fulfillment, p_cashier_id);

  if p_immediate_fulfillment then
    perform apply_order_completion_effects(v_order_id);
  end if;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('orders', v_order_id, 'insert',
    jsonb_build_object(
      'order_number', v_order_number, 'channel', p_channel,
      'total_amount', v_total, 'payment_status', v_payment_status
    ),
    p_cashier_id
  );

  return query select v_order_id, v_order_number, v_total, v_debt, v_payment_status;
end;
$$;

create or replace function create_pos_sale(
  p_till_id             uuid,
  p_shift_id            uuid,
  p_cashier_id          uuid,
  p_items               jsonb,
  p_payments            jsonb,
  p_customer_id         uuid    default null,
  p_discount_percent    numeric default 0,
  p_discount_amount     numeric default 0,
  p_client_generated_id uuid    default null
)
returns table (
  out_order_id       uuid,
  out_order_number   text,
  out_total_amount   numeric,
  out_debt_amount    numeric,
  out_payment_status payment_status
)
language sql
as $$
  select * from create_order_core(
    p_channel               => 'offline',
    p_items                 => p_items,
    p_payments              => p_payments,
    p_customer_id           => p_customer_id,
    p_discount_percent      => p_discount_percent,
    p_discount_amount       => p_discount_amount,
    p_till_id               => p_till_id,
    p_shift_id              => p_shift_id,
    p_cashier_id            => p_cashier_id,
    p_client_generated_id   => p_client_generated_id,
    p_immediate_fulfillment => true
  );
$$;

create or replace function create_online_order(
  p_channel             order_channel,
  p_external_order_id   text,
  p_items               jsonb,
  p_customer_id         uuid    default null,
  p_payments            jsonb   default '[]'::jsonb,
  p_discount_percent    numeric default 0,
  p_discount_amount     numeric default 0,
  p_delivery_address    text    default null,
  p_comment             text    default null,
  p_raw_webhook_payload jsonb   default null
)
returns table (
  out_order_id       uuid,
  out_order_number   text,
  out_total_amount   numeric,
  out_debt_amount    numeric,
  out_payment_status payment_status
)
language sql
as $$
  select * from create_order_core(
    p_channel               => p_channel,
    p_items                 => p_items,
    p_payments              => p_payments,
    p_customer_id           => p_customer_id,
    p_discount_percent      => p_discount_percent,
    p_discount_amount       => p_discount_amount,
    p_external_order_id     => p_external_order_id,
    p_raw_webhook_payload   => p_raw_webhook_payload,
    p_immediate_fulfillment => false,
    p_delivery_address      => p_delivery_address,
    p_comment               => p_comment
  );
$$;

-- ---------------------------------------------------------------------
-- 3. JADVALLARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop table if exists expenses cascade;
drop table if exists expense_categories cascade;
drop table if exists gift_card_transactions cascade;
drop table if exists gift_cards cascade;
drop table if exists promotion_usages cascade;
drop table if exists promotion_targets cascade;
drop table if exists promotions cascade;

-- ---------------------------------------------------------------------
-- 4. TIPLARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop type if exists promo_mechanism;
drop type if exists gift_card_status;
drop type if exists gift_card_txn_type;

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- - create_order_core/create_pos_sale/create_online_order 003-darajasiga
--   MUVAFFAQIYATLI qaytarildi — promo_code/gift_card parametrlari olib
--   tashlandi, lekin asosiy Order Service ishlashda davom etadi.
-- - `payment_type` enumiga hech qachon 'gift_card' qo'shilmagan edi
--   (004-modulning ataylab qilingan qarori) — shuning uchun bu yerda
--   enum bilan bog'liq murakkab rollback kerak emas.
-- - promotions/gift_cards/expenses jadvallaridagi tarixiy ma'lumot
--   QAYTARILMAS o'chiriladi — backup zarur.
-- =====================================================================
