-- =====================================================================
-- 037_pos_bonus_redemption.sql
--
-- POS'da savdo paytida mijozning BONUS balansini ishlatish imkoniyati.
-- `create_order_core()` funksiyasi endi yangi ixtiyoriy parametr
-- qabul qiladi: p_bonus_redeem_amount.
--
-- Mantiq:
--   1) Chegirmalar (qo'lda + promo) qo'llanilgandan KEYIN
--   2) Bonus balansidan SO'RALGAN summacha ayiriladi (lekin umumiy
--      summadan OSHIB KETMAYDI — avtomatik kesiladi)
--   3) Mijozning bonus_balance'i kamaytiriladi
--   4) customer_bonus_history'ga 'redeem' turi bilan yozuv qo'shiladi
--   5) To'lovlar KAMAYGAN summaga nisbatan hisoblanadi
--
-- Xavfsizlik: bonus balansidan ko'p ishlatib bo'lmaydi (aniq xato
-- beriladi), mijozsiz bonus ishlatib bo'lmaydi.
--
-- Qaytish turi o'zgargani uchun (yangi out_bonus_used maydoni),
-- avval eski funksiyani o'chirish kerak.
-- =====================================================================

drop function if exists create_order_core(
  order_channel, jsonb, jsonb, uuid, numeric, numeric, uuid, uuid, uuid,
  uuid, text, jsonb, boolean, text, text, text, text, numeric
);

CREATE OR REPLACE FUNCTION public.create_order_core(p_channel order_channel, p_items jsonb, p_payments jsonb DEFAULT '[]'::jsonb, p_customer_id uuid DEFAULT NULL::uuid, p_discount_percent numeric DEFAULT 0, p_discount_amount numeric DEFAULT 0, p_till_id uuid DEFAULT NULL::uuid, p_shift_id uuid DEFAULT NULL::uuid, p_cashier_id uuid DEFAULT NULL::uuid, p_client_generated_id uuid DEFAULT NULL::uuid, p_external_order_id text DEFAULT NULL::text, p_raw_webhook_payload jsonb DEFAULT NULL::jsonb, p_immediate_fulfillment boolean DEFAULT true, p_delivery_address text DEFAULT NULL::text, p_comment text DEFAULT NULL::text, p_promo_code text DEFAULT NULL::text, p_gift_card_code text DEFAULT NULL::text, p_gift_card_amount numeric DEFAULT NULL::numeric, p_bonus_redeem_amount numeric DEFAULT 0)
 RETURNS TABLE(out_order_id uuid, out_order_number text, out_total_amount numeric, out_debt_amount numeric, out_payment_status payment_status, out_bonus_used numeric)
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
  v_bonus_used numeric(12,2) := 0;                  -- YANGI: bonus ishlatish
  v_customer_bonus_balance numeric(12,2);           -- YANGI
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

    -- ✅ YANGI: agar item'da qo'lda kiritilgan narx bo'lsa (masalan
    -- kassir POS'da narxni o'zgartirgan bo'lsa), ENG YUQORI ustuvorlik
    -- shunga beriladi. Aks holda avvalgi mantiq (kanal narxi, keyin
    -- standart sotuv narxi) o'zgarishsiz qoladi.
    select coalesce(
      (item->>'price')::numeric,
      (select price from product_channel_prices where product_id = v_product_id and channel = p_channel),
      (select sale_price from products where id = v_product_id)
    ) into v_price;

    if v_price < 0 then
      raise exception 'Mahsulot narxi manfiy bo''lishi mumkin emas: %', v_product_id;
    end if;

    insert into order_items (order_id, product_id, quantity, price, cost_price, note)
    values (v_order_id, v_product_id, v_qty, v_price, (select cost_price from products where id = v_product_id), item->>'note')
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

  -- 6.1) YANGI: Bonus ishlatish (mijoz balansidan, chegirmadan KEYIN,
  -- to'lovlardan OLDIN qo'llaniladi — xuddi qo'shimcha chegirma kabi)
  if p_bonus_redeem_amount is not null and p_bonus_redeem_amount > 0 then
    if p_customer_id is null then
      raise exception 'Bonus ishlatish uchun mijoz tanlanishi shart';
    end if;

    select bonus_balance into v_customer_bonus_balance
    from customers where id = p_customer_id for update;

    if v_customer_bonus_balance is null then
      raise exception 'Mijoz topilmadi';
    end if;
    if p_bonus_redeem_amount > v_customer_bonus_balance then
      raise exception 'Bonus balansi yetarli emas (mavjud: %, so''ralgan: %)',
        v_customer_bonus_balance, p_bonus_redeem_amount;
    end if;

    -- Bonus summasi umumiy summadan oshib ketmasligi kerak
    v_bonus_used := least(p_bonus_redeem_amount, v_total);
    v_total := v_total - v_bonus_used;

    update customers set bonus_balance = bonus_balance - v_bonus_used where id = p_customer_id;

    insert into customer_bonus_history (customer_id, type, amount, order_id)
    values (p_customer_id, 'redeem', v_bonus_used, v_order_id);
  end if;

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

  return query select v_order_id, v_order_number, v_total, v_debt, v_payment_status, v_bonus_used;
end;
$function$

;
