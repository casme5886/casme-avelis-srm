-- =====================================================================
-- 004_commerce_extras.sql
-- Kosmetika SRM/ERP — PROMO/CHEGIRMA, GIFT CARD, XARAJATLAR, CASH FLOW
--
-- MUHIM ARXITEKTURA QARORI (murakkablikni kamaytirish uchun):
-- Gift Card to'lov turi sifatida `payment_type` enumiga QO'SHILMAYDI.
-- Sabab: PostgreSQL'da ALTER TYPE ... ADD VALUE bir xil tranzaksiya
-- ichida darhol ishlatilsa xato beradi ("unsafe use of new value").
-- Buning o'rniga gift card — chegirma/oldindan to'lovga o'xshash alohida
-- mexanizm: create_order_core() endi p_gift_card_code va
-- p_gift_card_amount parametrlarini qabul qiladi, uni to'lovlar
-- ro'yxatidan mustaqil hisoblaydi. Bu ham sodda, ham xavfsiz.
--
-- PURCHASE ORDER <-> ORDER integratsiyasi haqida eslatma: ular ATAYLAB
-- bog'lanmagan. purchase_orders — yetkazib beruvchidan kirim (tarmoq
-- ichi), orders — mijozga sotuv (tarmoqdan tashqi). Ikkalasi faqat
-- warehouse_id orqali bilvosita bog'lanadi (allaqachon mavjud). Yangi
-- jadval yoki FK qo'shish keraksiz murakkablik bo'lardi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ENUM TIPLARI
-- ---------------------------------------------------------------------
create type promo_mechanism    as enum ('percent_discount', 'fixed_discount', 'buy_x_get_y', 'free_gift');
create type gift_card_status   as enum ('active', 'used', 'expired');
create type gift_card_txn_type as enum ('issue', 'redeem', 'refund');

-- =====================================================================
-- 2. PROMOTIONS
--    Mexanizm turlari orthogonal qilib ajratilgan (percent/fixed/bogo/gift)
--    va boshlanish/tugash sanasi barcha turlar uchun UMUMIY (alohida
--    "time_limited" turi shart emas — bu ortiqcha murakkablik bo'lardi).
-- =====================================================================
create table promotions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  mechanism promo_mechanism not null,

  -- mexanizmga qarab kerakli maydonlar (CHECK bilan majburiy qilinadi)
  discount_percent numeric(5,2),
  discount_amount numeric(12,2),
  buy_quantity numeric(12,2),
  get_quantity numeric(12,2),
  gift_product_id uuid references products(id),

  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit_total int,
  usage_limit_per_customer int,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),

  constraint chk_mechanism_fields check (
    (mechanism = 'percent_discount' and discount_percent is not null) or
    (mechanism = 'fixed_discount'   and discount_amount  is not null) or
    (mechanism = 'buy_x_get_y'      and buy_quantity is not null and get_quantity is not null) or
    (mechanism = 'free_gift'        and gift_product_id is not null)
  ),
  constraint chk_promo_dates check (starts_at is null or ends_at is null or starts_at < ends_at)
);

create index idx_promotions_active on promotions(is_active) where is_active;

-- ---------------------------------------------------------------------
-- 2.1 Promo qamrovi — mahsulot/kategoriya/brend (aniq FK, polimorfik EMAS)
-- ---------------------------------------------------------------------
create table promotion_targets (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references promotions(id) on delete cascade,
  product_id uuid references products(id),
  category_id uuid references categories(id),
  brand_id uuid references brands(id),

  constraint chk_one_target check (
    (case when product_id is not null then 1 else 0 end) +
    (case when category_id is not null then 1 else 0 end) +
    (case when brand_id is not null then 1 else 0 end) = 1
  )
);

create index idx_promo_targets_promo on promotion_targets(promotion_id);
create index idx_promo_targets_product on promotion_targets(product_id) where product_id is not null;

-- ---------------------------------------------------------------------
-- 2.2 Promo ishlatilishi — bir order uchun bir marta (limit nazorati)
-- ---------------------------------------------------------------------
create table promotion_usages (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references promotions(id),
  order_id uuid not null references orders(id),
  customer_id uuid references customers(id),
  discount_applied numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (promotion_id, order_id)
);

create index idx_promo_usages_customer on promotion_usages(promotion_id, customer_id);

-- =====================================================================
-- 3. GIFT CARD / VOUCHER
-- =====================================================================
create table gift_cards (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  initial_balance numeric(12,2) not null check (initial_balance > 0),
  remaining_balance numeric(12,2) not null check (remaining_balance >= 0),
  currency_code text not null default 'UZS' references currencies(code),
  status gift_card_status not null default 'active',
  expires_at timestamptz,
  issued_to_customer_id uuid references customers(id),
  created_at timestamptz not null default now(),

  constraint chk_gc_remaining_lte_initial check (remaining_balance <= initial_balance)
);

create index idx_gift_cards_customer on gift_cards(issued_to_customer_id);

create table gift_card_transactions (
  id uuid primary key default gen_random_uuid(),
  gift_card_id uuid not null references gift_cards(id),
  order_id uuid references orders(id),
  amount numeric(12,2) not null check (amount > 0),
  type gift_card_txn_type not null,
  created_at timestamptz not null default now()
);

create index idx_gc_transactions_card on gift_card_transactions(gift_card_id);

-- =====================================================================
-- 4. XARAJATLAR (Cash Flow uchun asos)
-- =====================================================================
create table expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

insert into expense_categories (name) values
  ('Ijara'), ('Oylik'), ('Reklama'), ('Kommunal'), ('Transport'), ('Soliq'), ('Boshqa');

create table expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references expense_categories(id),
  branch_id uuid references branches(id),
  amount numeric(12,2) not null check (amount > 0),
  currency_code text not null default 'UZS' references currencies(code),
  description text,
  expense_date date not null default current_date,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_expenses_category on expenses(category_id);
create index idx_expenses_branch on expenses(branch_id);
create index idx_expenses_date on expenses(expense_date);

-- =====================================================================
-- 5. PROMO QO'LLASH FUNKSIYASI
--    create_order_core() dan chaqiriladi — order_items yaratilgach,
--    chegirma hisoblanishidan OLDIN (chunki BOGO uchun haqiqiy sotib
--    olingan miqdor kerak).
-- =====================================================================
create or replace function apply_promotion(
  p_promo_code            text,
  p_order_id              uuid,
  p_channel               order_channel,
  p_customer_id           uuid,
  p_warehouse_id          uuid,
  p_immediate_fulfillment boolean,
  p_created_by            uuid
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  promo record;
  v_qualifying_qty numeric(12,2) := 0;
  v_unit_price     numeric(12,2);
  v_discount       numeric(12,2) := 0;
  v_usage_count    int;
  v_per_customer   int;
begin
  select * into promo from promotions where code = p_promo_code and is_active for update;

  if promo is null then
    raise exception 'Promo kod topilmadi yoki faol emas: %', p_promo_code;
  end if;

  if promo.starts_at is not null and now() < promo.starts_at then
    raise exception 'Promo hali boshlanmagan: %', p_promo_code;
  end if;
  if promo.ends_at is not null and now() > promo.ends_at then
    raise exception 'Promo muddati tugagan: %', p_promo_code;
  end if;

  if promo.usage_limit_total is not null then
    select count(*) into v_usage_count from promotion_usages where promotion_id = promo.id;
    if v_usage_count >= promo.usage_limit_total then
      raise exception 'Promo ishlatish limiti tugagan: %', p_promo_code;
    end if;
  end if;

  if promo.usage_limit_per_customer is not null and p_customer_id is not null then
    select count(*) into v_per_customer
      from promotion_usages where promotion_id = promo.id and customer_id = p_customer_id;
    if v_per_customer >= promo.usage_limit_per_customer then
      raise exception 'Siz bu promo kodni allaqachon ishlatgansiz';
    end if;
  end if;

  -- Qamrovga mos order_items yig'indisi (agar target belgilanmagan bo'lsa — barchasi)
  if exists (select 1 from promotion_targets where promotion_id = promo.id) then
    select coalesce(sum(oi.quantity), 0), avg(oi.price)
      into v_qualifying_qty, v_unit_price
      from order_items oi
      join products p on p.id = oi.product_id
      where oi.order_id = p_order_id
        and exists (
          select 1 from promotion_targets pt
          where pt.promotion_id = promo.id
            and (pt.product_id = oi.product_id or pt.category_id = p.category_id or pt.brand_id = p.brand_id)
        );
  else
    select coalesce(sum(oi.quantity), 0), avg(oi.price)
      into v_qualifying_qty, v_unit_price
      from order_items oi where oi.order_id = p_order_id;
  end if;

  case promo.mechanism
    when 'percent_discount' then
      select sum(subtotal) * promo.discount_percent / 100 into v_discount
        from order_items where order_id = p_order_id;

    when 'fixed_discount' then
      v_discount := promo.discount_amount;

    when 'buy_x_get_y' then
      v_discount := floor(v_qualifying_qty / (promo.buy_quantity + promo.get_quantity))
                    * promo.get_quantity * coalesce(v_unit_price, 0);

    when 'free_gift' then
      v_discount := 0;  -- pul chegirmasi emas, bepul mahsulot qo'shiladi
      insert into order_items (order_id, product_id, quantity, price, cost_price)
      values (p_order_id, promo.gift_product_id, 1, 0,
        (select cost_price from products where id = promo.gift_product_id));

      if p_immediate_fulfillment then
        perform consume_stock_fifo_fefo(promo.gift_product_id, p_warehouse_id, 1, 'sotuv', p_order_id, p_created_by);
      else
        perform reserve_stock(promo.gift_product_id, p_warehouse_id, p_channel, p_order_id, 1, null);
      end if;
  end case;

  insert into promotion_usages (promotion_id, order_id, customer_id, discount_applied)
  values (promo.id, p_order_id, p_customer_id, v_discount);

  return coalesce(v_discount, 0);
end;
$$;

-- =====================================================================
-- 6. GIFT CARD ISHLATISH FUNKSIYASI
-- =====================================================================
create or replace function redeem_gift_card(
  p_code text,
  p_amount numeric,
  p_order_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  gc record;
begin
  select * into gc from gift_cards where code = p_code for update;

  if gc is null then
    raise exception 'Gift card topilmadi: %', p_code;
  end if;
  if gc.status <> 'active' then
    raise exception 'Gift card faol emas (status: %)', gc.status;
  end if;
  if gc.expires_at is not null and now() > gc.expires_at then
    raise exception 'Gift card muddati tugagan: %', p_code;
  end if;
  if gc.remaining_balance < p_amount then
    raise exception 'Gift card balansi yetarli emas. Qolgan: %, so''ralgan: %', gc.remaining_balance, p_amount;
  end if;

  update gift_cards
    set remaining_balance = remaining_balance - p_amount,
        status = case when remaining_balance - p_amount <= 0 then 'used' else status end
    where id = gc.id;

  insert into gift_card_transactions (gift_card_id, order_id, amount, type)
  values (gc.id, p_order_id, p_amount, 'redeem');
end;
$$;

-- =====================================================================
-- 7. create_order_core() — PROMO_CODE VA GIFT_CARD QO'LLAB-QUVVATLASH
--    BILAN TO'LIQ QAYTA E'LON QILINADI.
--
--    ESLATMA (PostgreSQL cheklovi): CREATE OR REPLACE FUNCTION bir xil
--    nomdagi funksiyaning ICHINI o'zgartirish uchun BUTUN tanasi qayta
--    yozilishi shart (qisman "patch" qilib bo'lmaydi). Shuning uchun
--    003-dagi funksiya shu yerda to'liq qaytarilgan + promo/gift card
--    qismlari (# BELGILANGAN) qo'shilgan.
-- =====================================================================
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
  p_comment               text     default null,
  p_promo_code            text     default null,   -- # YANGI
  p_gift_card_code        text     default null,    -- # YANGI
  p_gift_card_amount      numeric  default null     -- # YANGI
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
    values (v_order_id, (pay->>'amount')::numeric, (pay->>'payment_type')::payment_type, p_cashier_id);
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
$$;

-- =====================================================================
-- 8. WRAPPERLARNI PROMO/GIFT-CARD PARAMETRLARI BILAN QAYTA E'LON QILISH
-- =====================================================================
create or replace function create_pos_sale(
  p_till_id             uuid,
  p_shift_id            uuid,
  p_cashier_id          uuid,
  p_items               jsonb,
  p_payments            jsonb,
  p_customer_id         uuid    default null,
  p_discount_percent    numeric default 0,
  p_discount_amount     numeric default 0,
  p_client_generated_id uuid    default null,
  p_promo_code          text    default null,
  p_gift_card_code      text    default null,
  p_gift_card_amount    numeric default null
)
returns table (
  out_order_id uuid, out_order_number text, out_total_amount numeric,
  out_debt_amount numeric, out_payment_status payment_status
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
    p_immediate_fulfillment => true,
    p_promo_code            => p_promo_code,
    p_gift_card_code        => p_gift_card_code,
    p_gift_card_amount      => p_gift_card_amount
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
  p_raw_webhook_payload jsonb   default null,
  p_promo_code          text    default null,
  p_gift_card_code      text    default null,
  p_gift_card_amount    numeric default null
)
returns table (
  out_order_id uuid, out_order_number text, out_total_amount numeric,
  out_debt_amount numeric, out_payment_status payment_status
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
    p_comment               => p_comment,
    p_promo_code            => p_promo_code,
    p_gift_card_code        => p_gift_card_code,
    p_gift_card_amount      => p_gift_card_amount
  );
$$;

-- =====================================================================
-- 9. FOYDA/MARJA HISOBOT VIEW'I (talab #8 — yangi jadval EMAS, view)
-- =====================================================================
create or replace view v_order_profit as
select
  o.id as order_id,
  o.order_number,
  o.channel,
  o.created_at,
  sum(oi.subtotal) as revenue,
  sum(oi.quantity * oi.cost_price) as cost,
  sum(oi.subtotal - oi.quantity * oi.cost_price) as profit,
  case when sum(oi.subtotal) > 0
    then round(sum(oi.subtotal - oi.quantity * oi.cost_price) / sum(oi.subtotal) * 100, 2)
    else 0
  end as margin_percent
from orders o
join order_items oi on oi.order_id = o.id
where o.status = 'completed'
group by o.id, o.order_number, o.channel, o.created_at;

-- =====================================================================
-- 10. CASH FLOW VIEW'I (talab — yangi jadval EMAS, mavjudlardan hisoblanadi)
-- =====================================================================
create or replace view v_cash_flow_daily as
with sales_cash_in as (
  select date_trunc('day', p.paid_at) as day, sum(p.amount) as amount
  from payments p
  where p.payment_type = 'naqd'
  group by 1
),
shift_in as (
  select date_trunc('day', created_at) as day, sum(amount) as amount
  from shift_cash_movements
  where type in ('cash_in', 'boshlangich')
  group by 1
),
shift_out as (
  select date_trunc('day', created_at) as day, sum(amount) as amount
  from shift_cash_movements
  where type in ('cash_out', 'inkassatsiya', 'xarajat')
  group by 1
),
expense_out as (
  select date_trunc('day', expense_date::timestamptz) as day, sum(amount) as amount
  from expenses
  group by 1
)
select
  coalesce(sc.day, si.day, so.day, eo.day) as day,
  coalesce(sc.amount, 0) as sales_cash_in,
  coalesce(si.amount, 0) as shift_cash_in,
  coalesce(so.amount, 0) as shift_cash_out,
  coalesce(eo.amount, 0) as expenses_out,
  coalesce(sc.amount, 0) + coalesce(si.amount, 0) - coalesce(so.amount, 0) - coalesce(eo.amount, 0) as net_cash_flow
from sales_cash_in sc
full outer join shift_in si on si.day = sc.day
full outer join shift_out so on so.day = coalesce(sc.day, si.day)
full outer join expense_out eo on eo.day = coalesce(sc.day, si.day, so.day);

-- =====================================================================
-- 11. ROLLBACK SKRIPTI (talab: migratsiyani orqaga qaytarish imkoniyati)
--     Bu qism ISHGA TUSHIRISH UCHUN EMAS — hujjat sifatida saqlanadi.
--     Kerak bo'lsa quyidagi buyruqlarni alohida ijro eting.
-- =====================================================================
-- drop view if exists v_cash_flow_daily;
-- drop view if exists v_order_profit;
-- drop function if exists create_online_order(order_channel, text, jsonb, uuid, jsonb, numeric, numeric, text, text, jsonb, text, text, numeric);
-- drop function if exists create_pos_sale(uuid, uuid, uuid, jsonb, jsonb, uuid, numeric, numeric, uuid, text, text, numeric);
-- drop function if exists create_order_core(order_channel, jsonb, jsonb, uuid, numeric, numeric, uuid, uuid, uuid, uuid, text, jsonb, boolean, text, text, text, text, numeric);
-- drop function if exists redeem_gift_card(text, numeric, uuid);
-- drop function if exists apply_promotion(text, uuid, order_channel, uuid, uuid, boolean, uuid);
-- drop table if exists expenses;
-- drop table if exists expense_categories;
-- drop table if exists gift_card_transactions;
-- drop table if exists gift_cards;
-- drop table if exists promotion_usages;
-- drop table if exists promotion_targets;
-- drop table if exists promotions;
-- drop type if exists gift_card_txn_type;
-- drop type if exists gift_card_status;
-- drop type if exists promo_mechanism;
-- ESLATMA: 003-dagi create_order_core/create_pos_sale/create_online_order
-- versiyalarini TIKLASH kerak bo'lsa, 003_orders_pos.sql faylidagi
-- funksiya ta'riflarini qayta ishga tushiring (rollback = versiyani almashtirish).

-- =====================================================================
-- MUHIM ESLATMALAR
-- =====================================================================
-- 1) Promo va gift card create_order_core() ga PARAMETR sifatida
--    qo'shildi, alohida "promo order type" yoki "gift card order type"
--    yaratilmadi — bitta yagona Order Service tamoyili buzilmadi.
--
-- 2) `payment_type` enumiga hech narsa qo'shilmadi (gift card uni
--    ishlatmaydi) — bu Postgres'ning "enum qiymati bir xil tranzaksiyada
--    ishlatilmasin" cheklovidan qochish uchun ATAYLAB qilingan tanlov.
--
-- 3) Keyingi fayl: 005_operations.sql
--    (returns, defects — endi ko'p-ombor va batch bilan mos holda qayta
--     qurilishi kerak, chunki eski oddiy versiyasi 001-qoralamada qolgan
--     edi; shuningdek delivery, attachments bilan bog'lash)
-- =====================================================================
