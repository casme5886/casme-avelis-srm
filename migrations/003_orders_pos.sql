-- =====================================================================
-- 003_orders_pos.sql
-- Kosmetika SRM/ERP — ORDERS, POS, TILL/SHIFT, MIXED PAYMENT,
-- OFFLINE SYNC, WEBHOOK IDEMPOTENCY
--
-- ARXITEKTURA PRINSIPI: bitta umumiy "Order Service"
-- (create_order_core()) — create_pos_sale() va create_online_order()
-- ikkalasi ham shu yagona funksiyani chaqiradi. Kod takrorlanmaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ENUM TIPLARI
-- ---------------------------------------------------------------------
create type order_status       as enum ('new', 'processing', 'completed', 'cancelled', 'returned');
create type payment_status     as enum ('unpaid', 'partial', 'paid');
create type fulfillment_status as enum ('pending', 'picking', 'packed', 'shipped', 'delivered', 'returned');
create type payment_type       as enum ('naqd', 'karta', 'click', 'payme', 'qarz');
create type shift_status       as enum ('open', 'closed');
create type cash_movement_type as enum ('cash_in', 'cash_out', 'inkassatsiya', 'xarajat', 'boshlangich');
create type bonus_type         as enum ('earn', 'redeem', 'cashback', 'expire');
create type debt_party         as enum ('customer', 'supplier');
create type debt_direction     as enum ('bizga_qarz', 'bizdan_qarz');

-- =====================================================================
-- 2. AUDIT LOG (bu faylda kerak bo'lgani uchun endi yaratiladi)
-- =====================================================================
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid,
  action text not null,                    -- insert / update / delete / complete_effects / ...
  old_data jsonb,
  new_data jsonb,
  user_id uuid references profiles(id),
  ip_address text,
  created_at timestamptz not null default now()
);

create index idx_audit_table_record on audit_logs(table_name, record_id);
create index idx_audit_created_at on audit_logs(created_at);

-- =====================================================================
-- 3. QARZDORLIK (financial support — orders'dan oldin kerak)
-- =====================================================================
create table debts (
  id uuid primary key default gen_random_uuid(),
  party_type debt_party not null,
  customer_id uuid references customers(id),
  supplier_id uuid references suppliers(id),
  direction debt_direction not null,
  amount numeric(12,2) not null check (amount > 0),
  paid_amount numeric(12,2) not null default 0,
  order_id uuid,                           -- FK pastda qo'shiladi (orders yaratilgach)
  due_date date,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 4. TILL / SHIFT — HAR BIR KASSA MUSTAQIL (o'z pul qoldig'i, o'z smenasi)
-- =====================================================================
create table shifts (
  id uuid primary key default gen_random_uuid(),
  till_id uuid not null references tills(id),
  cashier_id uuid not null references profiles(id),
  opening_cash numeric(12,2) not null default 0,
  closing_cash numeric(12,2),
  expected_cash numeric(12,2),              -- yopishda hisoblangan (naqd savdo + boshlang'ich - chiqimlar)
  cash_difference numeric(12,2),            -- closing_cash - expected_cash (farq bo'lsa ko'rinadi)
  status shift_status not null default 'open',
  started_at timestamptz not null default now(),
  ended_at timestamptz,

  -- bitta kassada bir vaqtda faqat bitta OCHIQ smena bo'lishi mumkin
  constraint chk_shift_times check (ended_at is null or ended_at > started_at)
);

-- faqat bitta faol (open) smena bo'lishini DB darajasida kafolatlash:
create unique index idx_one_open_shift_per_till on shifts(till_id) where status = 'open';
create index idx_shifts_cashier on shifts(cashier_id);
create index idx_shifts_status on shifts(status);

create table shift_cash_movements (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references shifts(id),
  type cash_movement_type not null,
  amount numeric(12,2) not null check (amount > 0),
  note text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_cash_movements_shift on shift_cash_movements(shift_id);

-- =====================================================================
-- 5. ORDERS
--    Kelajakda yangi filial/kassa/kanal qo'shilganda schema o'zgarmaydi:
--    channel — enum (yangi qiymat ALTER TYPE bilan qo'shiladi),
--    till_id/warehouse_id — FK (yangi qatorlar qo'shilaveradi).
-- =====================================================================
create table orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique,                 -- trigger orqali avto-generatsiya

  channel order_channel not null,
  customer_id uuid references customers(id),
  warehouse_id uuid not null references warehouses(id),

  -- offline uchun majburiy, online uchun null
  till_id uuid references tills(id),
  shift_id uuid references shifts(id),
  cashier_id uuid references profiles(id),

  status order_status not null default 'new',
  payment_status payment_status not null default 'unpaid',
  fulfillment_status fulfillment_status not null default 'pending',

  total_amount numeric(12,2) not null default 0,
  discount_percent numeric(5,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  paid_amount numeric(12,2) not null default 0,
  debt_amount numeric(12,2) not null default 0,

  delivery_address text,
  comment text,

  -- OFFLINE SYNC (talab #4): frontend generatsiya qiladigan barqaror ID.
  -- Internet qaytganda shu ID orqali serverga yuboriladi — ikkinchi marta
  -- kelsa ham order ikki marta yaratilmaydi (idempotent).
  client_generated_id uuid,
  synced_at timestamptz,

  -- WEBHOOK IDEMPOTENCY (talab #5): Casme/Avelis tashqi order ID'si.
  external_order_id text,

  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chk_offline_requires_till_shift check (
    channel <> 'offline' or (till_id is not null and shift_id is not null and cashier_id is not null)
  )
);

-- Talab #4: offline queue'dan kelgan order ikki marta yaratilmasin
create unique index idx_orders_client_generated_id on orders(client_generated_id)
  where client_generated_id is not null;

-- Talab #5: Casme/Avelis'dan bir xil tashqi order ID ikki marta kelsa ham
-- duplicate order yaratilmasin
create unique index idx_orders_external_channel on orders(channel, external_order_id)
  where external_order_id is not null;

create index idx_orders_channel on orders(channel);
create index idx_orders_status on orders(status);
create index idx_orders_customer on orders(customer_id);
create index idx_orders_till on orders(till_id);
create index idx_orders_shift on orders(shift_id);
create index idx_orders_created_at on orders(created_at);

create trigger trg_orders_updated_at before update on orders for each row execute function set_updated_at();

alter table debts add constraint fk_debts_order foreign key (order_id) references orders(id);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id),
  quantity numeric(12,2) not null check (quantity > 0),
  price numeric(12,2) not null check (price >= 0),        -- sotuv narxi (order vaqtidagi, kanal bo'yicha)
  cost_price numeric(12,2) not null check (cost_price >= 0), -- HAQIQIY tannarx (FIFO/FEFO'dan olingan)
  subtotal numeric(12,2) generated always as (quantity * price) stored
);

create index idx_order_items_order on order_items(order_id);
create index idx_order_items_product on order_items(product_id);

-- PATCH: product_serials.order_item_id -> order_items(id) FK ENDI SHU
-- YERDA qo'shiladi (order_items jadvali endigina yaratildi). Bu FK
-- avval (xato bilan) 002_warehouse_batch.sql'da edi — u yerdan olib
-- tashlangan, chunki order_items o'sha faylda hali mavjud emas edi.
alter table product_serials
  add constraint fk_serials_order_item foreign key (order_item_id) references order_items(id);

-- PATCH: xuddi shu sabab bilan — stock_movements.related_order_id va
-- stock_reservations.order_id FK'lari ham 002_warehouse_batch.sql'da
-- INLINE yozilgan edi (orders(id)), lekin orders jadvali o'sha faylda
-- hali mavjud emas edi. Endi orders yaratilgach, shu yerda qo'shiladi.
alter table stock_movements
  add constraint fk_movements_order foreign key (related_order_id) references orders(id);

alter table stock_reservations
  add constraint fk_reservations_order foreign key (order_id) references orders(id);

-- =====================================================================
-- 6. STATUS VA FULFILLMENT TARIXI (talab #6)
-- =====================================================================
create table order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  old_status order_status,
  new_status order_status not null,
  changed_by uuid references profiles(id),
  changed_at timestamptz not null default now()
);

create table order_fulfillment_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  old_status fulfillment_status,
  new_status fulfillment_status not null,
  changed_by uuid references profiles(id),
  changed_at timestamptz not null default now()
);

create index idx_status_history_order on order_status_history(order_id);
create index idx_fulfillment_history_order on order_fulfillment_history(order_id);

-- =====================================================================
-- 7. TO'LOVLAR (MIXED PAYMENT — bitta orderda bir nechta qator)
-- =====================================================================
create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  amount numeric(12,2) not null check (amount > 0),
  payment_type payment_type not null,
  paid_at timestamptz not null default now(),
  received_by uuid references profiles(id)
);

create index idx_payments_order on payments(order_id);

-- =====================================================================
-- 8. REFUND — ALOHIDA TRANZAKSIYA (talab #7: eski payment'lar o'zgarmaydi)
-- =====================================================================
create table refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  amount numeric(12,2) not null check (amount > 0),
  payment_type payment_type not null,
  reason text,
  processed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_refunds_order on refunds(order_id);

-- =====================================================================
-- 9. WEBHOOK XARITASI (Casme/Avelis) — xom payload'ni ham saqlaydi
-- =====================================================================
create table external_order_map (
  id uuid primary key default gen_random_uuid(),
  channel order_channel not null,
  external_order_id text not null,
  order_id uuid not null references orders(id),
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  unique (channel, external_order_id)
);

-- =====================================================================
-- 10. LOYALTY BONUS TARIXI
-- =====================================================================
create table customer_bonus_history (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id),
  type bonus_type not null,
  amount numeric(12,2) not null,
  order_id uuid references orders(id),
  created_at timestamptz not null default now()
);

create index idx_bonus_history_customer on customer_bonus_history(customer_id);

-- =====================================================================
-- 11. order_number AVTOMATIK GENERATSIYASI
-- =====================================================================
create sequence if not exists casme_order_seq;
create sequence if not exists avelis_order_seq;
create sequence if not exists offline_order_seq;

create or replace function generate_order_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  seq_val bigint;
  prefix  text;
begin
  if new.order_number is not null then
    return new;
  end if;

  case new.channel
    when 'casme'   then seq_val := nextval('casme_order_seq');   prefix := 'CASME';
    when 'avelis'  then seq_val := nextval('avelis_order_seq');  prefix := 'AVELIS';
    when 'offline' then seq_val := nextval('offline_order_seq'); prefix := 'POS';
  end case;

  new.order_number := prefix || '-' || lpad(seq_val::text, 6, '0');
  return new;
end;
$$;

create trigger trg_generate_order_number
before insert on orders
for each row execute function generate_order_number();

-- =====================================================================
-- 12. consume_stock_fifo_fefo() NI QAYTA E'LON QILISH
--     (002-faylda "void" qaytargan, endi HAQIQIY TANNARXNI qaytarishi
--     kerak — order_items.cost_price aniq hisoblanishi uchun, talab #8)
-- =====================================================================
drop function if exists consume_stock_fifo_fefo(uuid, uuid, numeric, movement_reason, uuid, uuid);

create or replace function consume_stock_fifo_fefo(
  p_product_id       uuid,
  p_warehouse_id     uuid,
  p_quantity         numeric,
  p_reason           movement_reason,
  p_related_order_id uuid default null,
  p_created_by       uuid default null
)
returns numeric  -- iste'mol qilingan miqdorning UMUMIY TANNARXI (birlik narxi emas)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining_to_consume numeric(12,2) := p_quantity;
  v_available_total      numeric(12,2);
  v_total_cost            numeric(12,2) := 0;
  batch record;
  v_take numeric(12,2);
begin
  if p_quantity <= 0 then
    raise exception 'Chiqim miqdori musbat bo''lishi kerak';
  end if;

  select coalesce(sum(remaining_quantity), 0)
    into v_available_total
    from stock_batches
    where product_id = p_product_id
      and warehouse_id = p_warehouse_id
      and remaining_quantity > 0
    for update;

  if v_available_total < p_quantity then
    raise exception
      'Omborda yetarli qoldiq yo''q (product: %, ombor: %). Mavjud: %, kerak: %',
      p_product_id, p_warehouse_id, v_available_total, p_quantity
      using errcode = 'P0001';
  end if;

  for batch in
    select id, remaining_quantity, cost_price
    from stock_batches
    where product_id = p_product_id
      and warehouse_id = p_warehouse_id
      and remaining_quantity > 0
    order by
      (expiration_date is null) asc,
      expiration_date asc nulls last,
      received_at asc
    for update
  loop
    exit when v_remaining_to_consume <= 0;

    v_take := least(batch.remaining_quantity, v_remaining_to_consume);

    update stock_batches
      set remaining_quantity = remaining_quantity - v_take
      where id = batch.id;

    insert into stock_movements (
      product_id, warehouse_id, batch_id, type, reason,
      quantity, related_order_id, created_by
    ) values (
      p_product_id, p_warehouse_id, batch.id, 'chiqim', p_reason,
      v_take, p_related_order_id, p_created_by
    );

    v_total_cost := v_total_cost + (v_take * batch.cost_price);
    v_remaining_to_consume := v_remaining_to_consume - v_take;
  end loop;

  perform recalculate_warehouse_stock(p_product_id, p_warehouse_id);

  return v_total_cost;
end;
$$;

-- =====================================================================
-- 13. LOYALTY / BONUS HISOBLASH (talab #8)
-- =====================================================================
create or replace function apply_order_completion_effects(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  v_tier record;
  v_bonus_earned numeric(12,2) := 0;
  v_cashback     numeric(12,2) := 0;
  v_new_tier_id  uuid;
begin
  select * into o from orders where id = p_order_id;

  if o.customer_id is null then
    return;
  end if;

  select lt.* into v_tier
  from customers c
  left join loyalty_tiers lt on lt.id = c.tier_id
  where c.id = o.customer_id;

  v_bonus_earned := round(o.total_amount * 0.01 * coalesce(v_tier.bonus_multiplier, 1), 2);
  v_cashback     := round(o.total_amount * coalesce(v_tier.cashback_percent, 0) / 100, 2);

  if v_bonus_earned > 0 then
    update customers set bonus_balance = bonus_balance + v_bonus_earned where id = o.customer_id;
    insert into customer_bonus_history (customer_id, type, amount, order_id)
    values (o.customer_id, 'earn', v_bonus_earned, p_order_id);
  end if;

  if v_cashback > 0 then
    update customers set bonus_balance = bonus_balance + v_cashback where id = o.customer_id;
    insert into customer_bonus_history (customer_id, type, amount, order_id)
    values (o.customer_id, 'cashback', v_cashback, p_order_id);
  end if;

  -- eng yuqori mos keladigan loyalty darajasiga o'tkazish (umumiy xarid asosida)
  select id into v_new_tier_id
  from loyalty_tiers
  where min_spend <= (
    select coalesce(sum(total_amount), 0) from orders
    where customer_id = o.customer_id and status = 'completed'
  )
  order by min_spend desc
  limit 1;

  if v_new_tier_id is not null then
    update customers set tier_id = v_new_tier_id
    where id = o.customer_id and tier_id is distinct from v_new_tier_id;
  end if;

  -- ESLATMA: sof foyda/marja alohida saqlanmaydi — order_items.price va
  -- cost_price allaqachon aniq qiymatlarni saqlaydi, hisobot view'lari
  -- (004/005-fayllarda) shulardan real-time hisoblaydi.
  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('orders', p_order_id, 'complete_effects',
    jsonb_build_object('bonus_earned', v_bonus_earned, 'cashback', v_cashback), o.created_by);
end;
$$;

-- =====================================================================
-- 14. ORDER SERVICE — YAGONA MARKAZIY FUNKSIYA (talab #1, #2, #3, #9, #10)
--
--     create_pos_sale() va create_online_order() IKKALASI HAM shu
--     funksiyani chaqiradi — kod takrorlanmaydi.
--
--     BITTA TRANZAKSIYA ICHIDA: order -> order_items -> payment(lar) ->
--     stock (movement yoki reservation) -> status/fulfillment tarixi ->
--     audit_log -> (agar darhol yakunlansa) loyalty effektlari.
--     Har qanday qadam xato bersa — HAMMASI bekor bo'ladi (PL/pgSQL
--     funksiya ichidagi barcha amallar bitta tranzaksiya).
--
--     DEADLOCK OLDINI OLISH: order_items har doim product_id bo'yicha
--     saralangan holda ishlanadi — shunda ikkita parallel order bir xil
--     mahsulotlar to'plamini boshqa tartibda qulflab, bir-birini
--     bloklab qo'ymaydi (classic deadlock oldini olish texnikasi).
-- =====================================================================
create or replace function create_order_core(
  p_channel               order_channel,
  p_items                 jsonb,                       -- [{"product_id":"...","quantity":2}]
  p_payments              jsonb    default '[]'::jsonb, -- [{"payment_type":"naqd","amount":100000}]
  p_customer_id           uuid     default null,
  p_discount_percent      numeric  default 0,
  p_discount_amount       numeric  default 0,
  p_till_id               uuid     default null,
  p_shift_id              uuid     default null,
  p_cashier_id            uuid     default null,
  p_client_generated_id   uuid     default null,
  p_external_order_id     text     default null,
  p_raw_webhook_payload   jsonb    default null,
  p_immediate_fulfillment boolean  default true,        -- true=POS (darhol), false=online (reserve qilib, keyin jo'natiladi)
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
  ---------------------------------------------------------------------
  -- 0a) IDEMPOTENCY — offline queue (talab #4)
  ---------------------------------------------------------------------
  if p_client_generated_id is not null then
    select id into v_existing_id from orders where client_generated_id = p_client_generated_id;
    if v_existing_id is not null then
      return query
        select o.id, o.order_number, o.total_amount, o.debt_amount, o.payment_status
        from orders o where o.id = v_existing_id;
      return;
    end if;
  end if;

  ---------------------------------------------------------------------
  -- 0b) IDEMPOTENCY — webhook (talab #5)
  ---------------------------------------------------------------------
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

  ---------------------------------------------------------------------
  -- 1) Validatsiya
  ---------------------------------------------------------------------
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Buyurtma uchun kamida bitta mahsulot kerak';
  end if;

  ---------------------------------------------------------------------
  -- 2) Discount Permission (talab — rol bo'yicha maksimal chegirma)
  ---------------------------------------------------------------------
  if p_discount_percent > 0 then
    if p_cashier_id is null then
      raise exception 'Chegirma berish uchun foydalanuvchi (cashier_id) aniqlanishi kerak';
    end if;

    select role into v_role from profiles where id = p_cashier_id;
    select max_discount_percent into v_max_discount from role_discount_limits where role = v_role;

    if v_max_discount is not null and p_discount_percent > v_max_discount then
      raise exception
        'Chegirma limiti oshib ketdi. Rol: %, ruxsat etilgan maksimal: %%%, so''ralgan: %%%',
        v_role, v_max_discount, p_discount_percent
        using errcode = 'P0001';
    end if;
  end if;

  ---------------------------------------------------------------------
  -- 3) Till / Shift majburiy bog'lanishi (talab #9) + ombor aniqlash
  ---------------------------------------------------------------------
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
      from warehouses w
      join tills t on t.branch_id = w.branch_id
      where t.id = p_till_id
      limit 1;
  else
    select id into v_warehouse_id from warehouses where is_active limit 1;
  end if;

  if v_warehouse_id is null then
    raise exception 'Ombor aniqlanmadi (till_id yoki faol ombor topilmadi)';
  end if;

  ---------------------------------------------------------------------
  -- 4) Order yozuvini yaratish
  ---------------------------------------------------------------------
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

  ---------------------------------------------------------------------
  -- 5) order_items + stock (deadlock oldini olish uchun product_id
  --    bo'yicha saralangan tartibda ishlanadi)
  ---------------------------------------------------------------------
  for item in
    select value from jsonb_array_elements(p_items) as value
    order by (value->>'product_id')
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
    values (v_order_id, v_product_id, v_qty, v_price,
      (select cost_price from products where id = v_product_id))
    returning id into v_item_id;

    v_total := v_total + (v_qty * v_price);

    if p_immediate_fulfillment then
      if v_is_bundle then
        -- BUNDLE: o'zining emas, komponentlarining stocki kamayadi
        for comp in
          select component_product_id, quantity
          from bundle_items
          where bundle_product_id = v_product_id
          order by component_product_id
        loop
          perform consume_stock_fifo_fefo(
            comp.component_product_id, v_warehouse_id, comp.quantity * v_qty,
            'sotuv', v_order_id, p_cashier_id
          );
        end loop;
      else
        v_line_cost := consume_stock_fifo_fefo(
          v_product_id, v_warehouse_id, v_qty, 'sotuv', v_order_id, p_cashier_id
        );
        update order_items set cost_price = round(v_line_cost / v_qty, 2) where id = v_item_id;
      end if;
    else
      -- ONLINE: hozircha faqat band qilinadi, haqiqiy chiqim
      -- update_order_fulfillment() 'shipped' bosqichida sodir bo'ladi
      perform reserve_stock(v_product_id, v_warehouse_id, p_channel, v_order_id, v_qty, null);
    end if;
  end loop;

  ---------------------------------------------------------------------
  -- 6) Chegirmani qo'llash
  ---------------------------------------------------------------------
  v_total := greatest(
    v_total - coalesce(p_discount_amount, 0) - (v_total * coalesce(p_discount_percent, 0) / 100),
    0
  );

  ---------------------------------------------------------------------
  -- 7) MIXED PAYMENT — bir nechta to'lov turi
  ---------------------------------------------------------------------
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
    set total_amount = v_total,
        paid_amount  = v_paid_total,
        debt_amount  = v_debt,
        payment_status = v_payment_status
    where id = v_order_id;

  if v_debt > 0 then
    if p_customer_id is null then
      raise exception 'Qarzga sotish uchun mijoz tanlanishi shart (debt: %)', v_debt;
    end if;

    insert into debts (party_type, customer_id, direction, amount, order_id)
    values ('customer', p_customer_id, 'bizga_qarz', v_debt, v_order_id);

    update customers set total_debt = total_debt + v_debt where id = p_customer_id;
  end if;

  ---------------------------------------------------------------------
  -- 8) Webhook xaritasi (talab #5)
  ---------------------------------------------------------------------
  if p_external_order_id is not null then
    insert into external_order_map (channel, external_order_id, order_id, raw_payload)
    values (p_channel, p_external_order_id, v_order_id, p_raw_webhook_payload);
  end if;

  ---------------------------------------------------------------------
  -- 9) Status va fulfillment tarixi (talab #6)
  ---------------------------------------------------------------------
  insert into order_status_history (order_id, old_status, new_status, changed_by)
  values (v_order_id, null, v_status, p_cashier_id);

  insert into order_fulfillment_history (order_id, old_status, new_status, changed_by)
  values (v_order_id, null, v_fulfillment, p_cashier_id);

  ---------------------------------------------------------------------
  -- 10) Agar darhol yakunlangan bo'lsa (POS) — loyalty effektlari
  ---------------------------------------------------------------------
  if p_immediate_fulfillment then
    perform apply_order_completion_effects(v_order_id);
  end if;

  ---------------------------------------------------------------------
  -- 11) Audit log
  ---------------------------------------------------------------------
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

-- =====================================================================
-- 15. create_pos_sale() — OFFLINE POS UCHUN YUPQA WRAPPER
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
  p_client_generated_id uuid    default null   -- offline queue sinxronizatsiyasi uchun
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

-- =====================================================================
-- 16. create_online_order() — CASME / AVELIS WEBHOOK UCHUN YUPQA WRAPPER
-- =====================================================================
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

-- =====================================================================
-- 17. FULFILLMENT PIPELINE (talab #6, #11: Picking/Packing/Delivery)
--     pending -> picking -> packed -> shipped -> delivered
--     'shipped' bosqichida: rezervatsiya haqiqiy chiqimga aylanadi.
--     'delivered' bosqichida: order 'completed' bo'ladi, loyalty ishlaydi.
-- =====================================================================
create or replace function update_order_fulfillment(
  p_order_id   uuid,
  p_new_status fulfillment_status,
  p_changed_by uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  oi record;
  v_res record;
  v_line_cost numeric(12,2);
begin
  select * into o from orders where id = p_order_id for update;

  if o is null then
    raise exception 'Order topilmadi: %', p_order_id;
  end if;

  insert into order_fulfillment_history (order_id, old_status, new_status, changed_by)
  values (p_order_id, o.fulfillment_status, p_new_status, p_changed_by);

  update orders set fulfillment_status = p_new_status where id = p_order_id;

  -- 'shipped'ga o'tganda: rezervatsiyani haqiqiy stock chiqimiga aylantirish
  if p_new_status = 'shipped' and o.fulfillment_status <> 'shipped' then
    for oi in
      select * from order_items where order_id = p_order_id order by product_id
    loop
      v_line_cost := consume_stock_fifo_fefo(
        oi.product_id, o.warehouse_id, oi.quantity, 'sotuv', p_order_id, p_changed_by
      );
      update order_items set cost_price = round(v_line_cost / oi.quantity, 2) where id = oi.id;

      for v_res in
        select id from stock_reservations
        where order_id = p_order_id and product_id = oi.product_id and status = 'active'
        for update
      loop
        perform fulfill_reservation(v_res.id);
      end loop;
    end loop;
  end if;

  -- 'delivered'ga o'tganda: order yakunlanadi, loyalty ishga tushadi
  if p_new_status = 'delivered' then
    insert into order_status_history (order_id, old_status, new_status, changed_by)
    values (p_order_id, o.status, 'completed', p_changed_by);

    update orders set status = 'completed' where id = p_order_id;

    perform apply_order_completion_effects(p_order_id);
  end if;
end;
$$;

-- =====================================================================
-- 18. ORDER BEKOR QILISH (faqat hali yakunlanmagan order uchun)
-- =====================================================================
create or replace function cancel_order(p_order_id uuid, p_changed_by uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  v_res record;
begin
  select * into o from orders where id = p_order_id for update;

  if o is null then
    raise exception 'Order topilmadi: %', p_order_id;
  end if;

  if o.status = 'completed' then
    raise exception 'Yakunlangan orderni bekor qilib bo''lmaydi — buning o''rniga qaytarish (return) rasmiylashtiring';
  end if;

  for v_res in
    select id from stock_reservations
    where order_id = p_order_id and status = 'active'
    for update
  loop
    perform release_reservation(v_res.id);
  end loop;

  insert into order_status_history (order_id, old_status, new_status, changed_by)
  values (p_order_id, o.status, 'cancelled', p_changed_by);

  update orders set status = 'cancelled' where id = p_order_id;
end;
$$;

-- =====================================================================
-- 19. REFUND — ALOHIDA TRANZAKSIYA (talab #7)
-- =====================================================================
create or replace function process_refund(
  p_order_id     uuid,
  p_amount       numeric,
  p_payment_type payment_type,
  p_reason       text,
  p_processed_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refund_id uuid;
  v_paid numeric(12,2);
begin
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
$$;

-- =====================================================================
-- 20. SMENA OCHISH / YOPISH
-- =====================================================================
create or replace function open_shift(
  p_till_id uuid,
  p_cashier_id uuid,
  p_opening_cash numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift_id uuid;
begin
  if exists (select 1 from shifts where till_id = p_till_id and status = 'open') then
    raise exception 'Bu kassada allaqachon ochiq smena mavjud: %', p_till_id;
  end if;

  insert into shifts (till_id, cashier_id, opening_cash, status)
  values (p_till_id, p_cashier_id, p_opening_cash, 'open')
  returning id into v_shift_id;

  insert into shift_cash_movements (shift_id, type, amount, created_by)
  values (v_shift_id, 'boshlangich', p_opening_cash, p_cashier_id);

  return v_shift_id;
end;
$$;

create or replace function close_shift(
  p_shift_id uuid,
  p_closing_cash numeric,
  p_closed_by uuid
)
returns table (out_expected_cash numeric, out_difference numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift record;
  v_cash_sales numeric(12,2);
  v_cash_in numeric(12,2);
  v_cash_out numeric(12,2);
  v_expected numeric(12,2);
begin
  select * into v_shift from shifts where id = p_shift_id for update;

  if v_shift is null or v_shift.status <> 'open' then
    raise exception 'Smena topilmadi yoki allaqachon yopilgan: %', p_shift_id;
  end if;

  select coalesce(sum(p.amount), 0)
    into v_cash_sales
    from payments p
    join orders o on o.id = p.order_id
    where o.shift_id = p_shift_id and p.payment_type = 'naqd';

  select coalesce(sum(amount), 0) into v_cash_in
    from shift_cash_movements
    where shift_id = p_shift_id and type in ('cash_in', 'boshlangich');

  select coalesce(sum(amount), 0) into v_cash_out
    from shift_cash_movements
    where shift_id = p_shift_id and type in ('cash_out', 'inkassatsiya', 'xarajat');

  v_expected := v_cash_in + v_cash_sales - v_cash_out;

  update shifts
    set status = 'closed',
        closing_cash = p_closing_cash,
        expected_cash = v_expected,
        cash_difference = p_closing_cash - v_expected,
        ended_at = now()
    where id = p_shift_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('shifts', p_shift_id, 'close',
    jsonb_build_object('expected', v_expected, 'closing', p_closing_cash, 'difference', p_closing_cash - v_expected),
    p_closed_by);

  return query select v_expected, (p_closing_cash - v_expected);
end;
$$;

-- =====================================================================
-- MUHIM ESLATMALAR
-- =====================================================================
-- 1) create_order_core() — YAGONA "Order Service". create_pos_sale() va
--    create_online_order() faqat parametr moslashtiruvchi "thin wrapper"
--    (SQL tilida, hech qanday biznes-mantiq takrorlanmagan).
--
-- 2) Har ikkala wrapper ham bitta PL/pgSQL funksiya chaqiruvi bo'lgani
--    uchun butun jarayon (order + items + payment + stock + audit)
--    AVTOMATIK ravishda bitta tranzaksiya ichida — PostgreSQL funksiya
--    chaqiruvi statement darajasida atomik, ichkarida xato chiqsa hammasi
--    ROLLBACK bo'ladi.
--
-- 3) DEADLOCK OLDINI OLISH: order_items har doim product_id bo'yicha
--    saralanadi (consume_stock_fifo_fefo, update_order_fulfillment,
--    bundle_items ham); shifts va warehouse_stock FOR UPDATE bilan
--    izchil tartibda qulflanadi.
--
-- 4) Offline POS: frontend `p_client_generated_id` (frontend tomonda
--    generatsiya qilingan UUID) bilan create_pos_sale() chaqiradi.
--    Internet uzilgan paytda bu chaqiruv mahalliy queue'da saqlanadi;
--    internet qaytganda xuddi shu UUID bilan qayta yuboriladi — agar
--    server allaqachon shu ID bilan order yaratgan bo'lsa (masalan
--    birinchi urinish internetsiz "muvaffaqiyatli" ko'ringan, lekin
--    aslida keyin yetib borgan bo'lsa), funksiya darhol mavjud orderni
--    qaytaradi, ikkinchi marta yaratmaydi.
--
-- 5) Keyingi fayl: 004_commerce_extras.sql
--    (promotions, gift cards — bular ham create_order_core()ga bosqichma-
--    bosqich integratsiya qilinadi: chegirma manbai sifatida promo_code)
-- =====================================================================
