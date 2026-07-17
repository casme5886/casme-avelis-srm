-- =====================================================================
-- 030_free_form_payment_types.sql
--
-- MAQSAD: Admin istalgan vaqt, istalgan nomdagi to'lov turini
-- (masalan "Humo", "Uzcard", "Bank o'tkazmasi") QO'SHA OLISHI uchun,
-- `payment_type` ENUM'iga bog'liqlik butunlay OLIB TASHLANADI.
--
-- Avvalgi holat: har safar yangi to'lov turi kerak bo'lganda, ENUM'ga
-- qiymat qo'shish uchun ALOHIDA SQL migratsiya kerak edi (masalan
-- 029a/029b — Paynet uchun). Bu — admin panelidan real-time boshqarish
-- g'oyasiga zid edi.
--
-- YECHIM: 4 ta ustun (payments.payment_type, refunds.payment_type,
-- debt_payments.payment_type, payment_methods.code) ENUM'dan TEXT'ga
-- o'tkaziladi. 4 ta RPC funksiya (create_order_core, pay_customer_debt,
-- process_refund, process_return) shunga mos yangilanadi — faqat
-- parametr/ustun TURI o'zgaradi, BOSHQA HECH QANDAY BIZNES MANTIQ
-- o'zgarmaydi.
--
-- `payment_type` ENUM turi o'zi DROP QILINMAYDI (xavfsizlik uchun —
-- kelajakda biror joyda kutilmagan bog'liqlik chiqib qolsa, uni
-- topish osonroq bo'lishi uchun; ishlatilmay qoladi, xolos).
-- =====================================================================

-- ---- 1) Bog'liq view'ni vaqtincha olib tashlash ----
-- (v_cash_flow_daily payments.payment_type ustuniga bog'liq — ustun
-- turi o'zgartirilgach, quyida QAYTA YARATILADI, bir xil mantiq bilan.)

drop view if exists v_cash_flow_daily;

-- ---- 2) Ustun turlarini ENUM'dan TEXT'ga o'tkazish ----

alter table payments alter column payment_type type text using payment_type::text;
alter table refunds alter column payment_type type text using payment_type::text;
alter table debt_payments alter column payment_type type text using payment_type::text;
alter table payment_methods alter column code type text using code::text;

-- ---- 3) v_cash_flow_daily'ni QAYTA yaratish ----
-- (bir xil mantiq — faqat `= 'naqd'::payment_type` endi `= 'naqd'`,
-- chunki ustun endi TEXT.)

create view v_cash_flow_daily as
 WITH sales_cash_in AS (
         SELECT date_trunc('day'::text, p.paid_at) AS day,
            sum(p.amount) AS amount
           FROM payments p
          WHERE p.payment_type = 'naqd'
          GROUP BY (date_trunc('day'::text, p.paid_at))
        ), shift_in AS (
         SELECT date_trunc('day'::text, shift_cash_movements.created_at) AS day,
            sum(shift_cash_movements.amount) AS amount
           FROM shift_cash_movements
          WHERE shift_cash_movements.type = ANY (ARRAY['cash_in'::cash_movement_type, 'boshlangich'::cash_movement_type])
          GROUP BY (date_trunc('day'::text, shift_cash_movements.created_at))
        ), shift_out AS (
         SELECT date_trunc('day'::text, shift_cash_movements.created_at) AS day,
            sum(shift_cash_movements.amount) AS amount
           FROM shift_cash_movements
          WHERE shift_cash_movements.type = ANY (ARRAY['cash_out'::cash_movement_type, 'inkassatsiya'::cash_movement_type, 'xarajat'::cash_movement_type])
          GROUP BY (date_trunc('day'::text, shift_cash_movements.created_at))
        ), expense_out AS (
         SELECT date_trunc('day'::text, expenses.expense_date::timestamp with time zone) AS day,
            sum(expenses.amount) AS amount
           FROM expenses
          GROUP BY (date_trunc('day'::text, expenses.expense_date::timestamp with time zone))
        )
 SELECT COALESCE(sc.day, si.day, so.day, eo.day) AS day,
    COALESCE(sc.amount, 0::numeric) AS sales_cash_in,
    COALESCE(si.amount, 0::numeric) AS shift_cash_in,
    COALESCE(so.amount, 0::numeric) AS shift_cash_out,
    COALESCE(eo.amount, 0::numeric) AS expenses_out,
    COALESCE(sc.amount, 0::numeric) + COALESCE(si.amount, 0::numeric) - COALESCE(so.amount, 0::numeric) - COALESCE(eo.amount, 0::numeric) AS net_cash_flow
   FROM sales_cash_in sc
     FULL JOIN shift_in si ON si.day = sc.day
     FULL JOIN shift_out so ON so.day = COALESCE(sc.day, si.day)
     FULL JOIN expense_out eo ON eo.day = COALESCE(sc.day, si.day, so.day);

-- ---- 4) RPC funksiyalarni yangilash (faqat tur o'zgardi) ----

CREATE OR REPLACE FUNCTION public.create_order_core(p_channel order_channel, p_items jsonb, p_payments jsonb DEFAULT '[]'::jsonb, p_customer_id uuid DEFAULT NULL::uuid, p_discount_percent numeric DEFAULT 0, p_discount_amount numeric DEFAULT 0, p_till_id uuid DEFAULT NULL::uuid, p_shift_id uuid DEFAULT NULL::uuid, p_cashier_id uuid DEFAULT NULL::uuid, p_client_generated_id uuid DEFAULT NULL::uuid, p_external_order_id text DEFAULT NULL::text, p_raw_webhook_payload jsonb DEFAULT NULL::jsonb, p_immediate_fulfillment boolean DEFAULT true, p_delivery_address text DEFAULT NULL::text, p_comment text DEFAULT NULL::text, p_promo_code text DEFAULT NULL::text, p_gift_card_code text DEFAULT NULL::text, p_gift_card_amount numeric DEFAULT NULL::numeric)
 RETURNS TABLE(out_order_id uuid, out_order_number text, out_total_amount numeric, out_debt_amount numeric, out_payment_status payment_status)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  v_promo_discount numeric(12,2) := 0;              -- # YANGI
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
  -- 0a) IDEMPOTENCY — offline queue
  if p_client_generated_id is not null then
    select id into v_existing_id from orders where client_generated_id = p_client_generated_id;
    if v_existing_id is not null then
      return query
        select o.id, o.order_number, o.total_amount, o.debt_amount, o.payment_status
        from orders o where o.id = v_existing_id;
      return;
    end if;
  end if;

  -- 0b) IDEMPOTENCY — webhook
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

  -- 1) Validatsiya
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Buyurtma uchun kamida bitta mahsulot kerak';
  end if;

  -- 2) Discount Permission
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

  -- 3) Till / Shift / Ombor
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

  -- 4) Order yaratish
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

  -- 5) order_items + stock (product_id bo'yicha saralangan — deadlock oldini olish)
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

  -- # YANGI: 5.1) Promo kod qo'llash (order_items yaratilgach — BOGO uchun kerak)
  if p_promo_code is not null then
    v_promo_discount := apply_promotion(
      p_promo_code, v_order_id, p_channel, p_customer_id,
      v_warehouse_id, p_immediate_fulfillment, p_cashier_id
    );
  end if;

  -- 6) Chegirmalarni birlashtirib qo'llash (qo'lda + promo)
  v_total := greatest(
    v_total
      - coalesce(p_discount_amount, 0)
      - v_promo_discount
      - (v_total * coalesce(p_discount_percent, 0) / 100),
    0
  );

  -- 7) MIXED PAYMENT
  for pay in select * from jsonb_array_elements(p_payments) loop
    insert into payments (order_id, amount, payment_type, received_by)
    values (v_order_id, (pay->>'amount')::numeric, (pay->>'payment_type'), p_cashier_id);
    v_paid_total := v_paid_total + (pay->>'amount')::numeric;
  end loop;

  -- # YANGI: 7.1) Gift card orqali to'lov (mixed paymentdan mustaqil)
  if p_gift_card_code is not null and p_gift_card_amount is not null and p_gift_card_amount > 0 then
    perform redeem_gift_card(p_gift_card_code, p_gift_card_amount, v_order_id);
    v_paid_total := v_paid_total + p_gift_card_amount;
  end if;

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

  -- 8) Webhook xaritasi
  if p_external_order_id is not null then
    insert into external_order_map (channel, external_order_id, order_id, raw_payload)
    values (p_channel, p_external_order_id, v_order_id, p_raw_webhook_payload);
  end if;

  -- 9) Tarix
  insert into order_status_history (order_id, old_status, new_status, changed_by)
  values (v_order_id, null, v_status, p_cashier_id);
  insert into order_fulfillment_history (order_id, old_status, new_status, changed_by)
  values (v_order_id, null, v_fulfillment, p_cashier_id);

  -- 10) Loyalty effektlari (darhol yakunlangan bo'lsa)
  if p_immediate_fulfillment then
    perform apply_order_completion_effects(v_order_id);
  end if;

  -- 11) Audit
  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('orders', v_order_id, 'insert',
    jsonb_build_object(
      'order_number', v_order_number, 'channel', p_channel, 'total_amount', v_total,
      'payment_status', v_payment_status, 'promo_discount', v_promo_discount
    ),
    p_cashier_id
  );

  return query select v_order_id, v_order_number, v_total, v_debt, v_payment_status;
end;
$function$;


CREATE OR REPLACE FUNCTION public.pay_customer_debt(p_customer_id uuid, p_amount numeric, p_payment_type text, p_processed_by uuid, p_debt_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(out_amount_applied numeric, out_remaining_customer_debt numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_remaining_to_pay numeric(12,2) := p_amount;
  v_take             numeric(12,2);
  v_total_applied    numeric(12,2) := 0;
  v_new_total_debt   numeric(12,2);
  v_role             user_role;
  debt               record;
begin
  -- ROL TEKSHIRUVI: debts_write (007) bilan bir xil ro'yxat
  select role into v_role from profiles where id = p_processed_by;
  if v_role is null or v_role not in ('admin', 'menejer', 'kassir', 'operator') then
    raise exception 'Bu rol qarz to''lovini qabul qila olmaydi: %', coalesce(v_role::text, 'noma''lum')
      using errcode = 'P0001';
  end if;

  if p_amount <= 0 then
    raise exception 'To''lov summasi musbat bo''lishi kerak';
  end if;

  -- Mijoz qatorini qulflash — total_debt'ni izchil yangilash uchun
  perform 1 from customers where id = p_customer_id for update;
  if not found then
    raise exception 'Mijoz topilmadi: %', p_customer_id;
  end if;

  if p_debt_id is not null then
    -- Aniq bitta qarz yozuvini yopish
    select * into debt from debts
      where id = p_debt_id and customer_id = p_customer_id
        and party_type = 'customer' and status = 'open'
      for update;

    if debt is null then
      raise exception 'Ochiq qarz yozuvi topilmadi yoki allaqachon yopilgan: %', p_debt_id;
    end if;

    v_take := least(debt.amount - debt.paid_amount, v_remaining_to_pay);

    update debts
      set paid_amount = paid_amount + v_take,
          status = case when paid_amount + v_take >= amount then 'closed' else 'open' end
      where id = debt.id;

    insert into debt_payments (customer_id, debt_id, amount, payment_type, processed_by)
    values (p_customer_id, debt.id, v_take, p_payment_type, p_processed_by);

    v_total_applied := v_take;
    v_remaining_to_pay := v_remaining_to_pay - v_take;
  else
    -- FIFO: eng eski ochiq qarzlardan boshlab avtomatik taqsimlash
    for debt in
      select * from debts
      where customer_id = p_customer_id and party_type = 'customer' and status = 'open'
      order by created_at asc
      for update
    loop
      exit when v_remaining_to_pay <= 0;

      v_take := least(debt.amount - debt.paid_amount, v_remaining_to_pay);
      if v_take <= 0 then
        continue;
      end if;

      update debts
        set paid_amount = paid_amount + v_take,
            status = case when paid_amount + v_take >= amount then 'closed' else 'open' end
        where id = debt.id;

      insert into debt_payments (customer_id, debt_id, amount, payment_type, processed_by)
      values (p_customer_id, debt.id, v_take, p_payment_type, p_processed_by);

      v_total_applied := v_total_applied + v_take;
      v_remaining_to_pay := v_remaining_to_pay - v_take;
    end loop;
  end if;

  if v_total_applied = 0 then
    raise exception 'Yopish uchun ochiq qarz topilmadi (mijoz: %)', p_customer_id;
  end if;

  update customers
    set total_debt = greatest(total_debt - v_total_applied, 0)
    where id = p_customer_id
    returning total_debt into v_new_total_debt;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values (
    'customers', p_customer_id, 'debt_payment',
    jsonb_build_object(
      'amount_applied', v_total_applied,
      'unallocated_remainder', v_remaining_to_pay,
      'payment_type', p_payment_type,
      'debt_id', p_debt_id
    ),
    p_processed_by
  );

  return query select v_total_applied, v_new_total_debt;
end;
$function$;


CREATE OR REPLACE FUNCTION public.process_refund(p_order_id uuid, p_amount numeric, p_payment_type text, p_reason text, p_processed_by uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_refund_id uuid;
  v_paid numeric(12,2);
begin
  -- # YANGI
  perform require_role(p_processed_by, array['admin', 'menejer', 'kassir']::user_role[]);

  select paid_amount into v_paid from orders where id = p_order_id for update;

  if v_paid is null then
    raise exception 'Order topilmadi: %', p_order_id;
  end if;

  if v_paid < p_amount then
    raise exception 'Refund summasi to''langan summadan katta bo''lishi mumkin emas. To''langan: %, so''ralgan: %',
      v_paid, p_amount;
  end if;

  insert into refunds (order_id, amount, payment_type, reason, processed_by)
  values (p_order_id, p_amount, p_payment_type, p_reason, p_processed_by)
  returning id into v_refund_id;

  update orders set paid_amount = paid_amount - p_amount where id = p_order_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('refunds', v_refund_id, 'insert',
    jsonb_build_object('order_id', p_order_id, 'amount', p_amount, 'reason', p_reason),
    p_processed_by);

  return v_refund_id;
end;
$function$;


CREATE OR REPLACE FUNCTION public.process_return(p_order_item_id uuid, p_quantity numeric, p_reason text, p_is_resellable boolean, p_refund_amount numeric DEFAULT 0, p_refund_payment_type text DEFAULT 'naqd', p_processed_by uuid DEFAULT NULL::uuid, p_serial_number text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  oi record;
  o record;
  v_already_returned numeric(12,2);
  v_return_id uuid;
  v_batch_id uuid;
begin
  -- # YANGI
  perform require_role(p_processed_by, array['admin', 'menejer', 'kassir']::user_role[]);

  select * into oi from order_items where id = p_order_item_id for update;
  if oi is null then
    raise exception 'Order item topilmadi: %', p_order_item_id;
  end if;

  select * into o from orders where id = oi.order_id for update;

  select coalesce(sum(quantity), 0) into v_already_returned
    from returns where order_item_id = p_order_item_id;

  if v_already_returned + p_quantity > oi.quantity then
    raise exception
      'Qaytarilayotgan miqdor sotilgan miqdordan oshib ketdi. Sotilgan: %, oldin qaytarilgan: %, hozir: %',
      oi.quantity, v_already_returned, p_quantity;
  end if;

  insert into returns (
    order_id, order_item_id, product_id, warehouse_id, quantity,
    reason, is_resellable, refund_amount, channel, processed_by
  ) values (
    o.id, p_order_item_id, oi.product_id, o.warehouse_id, p_quantity,
    p_reason, p_is_resellable, p_refund_amount, o.channel, p_processed_by
  )
  returning id into v_return_id;

  v_batch_id := receive_stock_batch(
    p_product_id       => oi.product_id,
    p_warehouse_id      => o.warehouse_id,
    p_quantity          => p_quantity,
    p_cost_price        => oi.cost_price,
    p_created_by        => p_processed_by,
    p_movement_reason   => 'qaytarish'
  );

  if not p_is_resellable then
    update stock_batches set remaining_quantity = remaining_quantity - p_quantity where id = v_batch_id;

    insert into stock_movements (product_id, warehouse_id, batch_id, type, reason, quantity, related_order_id, created_by)
    values (oi.product_id, o.warehouse_id, v_batch_id, 'chiqim', 'brak', p_quantity, o.id, p_processed_by);

    perform recalculate_warehouse_stock(oi.product_id, o.warehouse_id);
  end if;

  if p_serial_number is not null then
    update product_serials
      set status = 'returned', order_item_id = null
      where serial_number = p_serial_number and product_id = oi.product_id;
  end if;

  if p_refund_amount > 0 then
    perform process_refund(o.id, p_refund_amount, p_refund_payment_type,
      'Qaytarish: ' || coalesce(p_reason, ''), p_processed_by);
  end if;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('returns', v_return_id, 'insert',
    jsonb_build_object('order_item_id', p_order_item_id, 'quantity', p_quantity, 'resellable', p_is_resellable),
    p_processed_by);

  return v_return_id;
end;
$function$;

