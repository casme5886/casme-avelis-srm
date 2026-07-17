-- =====================================================================
-- 005_operations.sql
-- Kosmetika SRM/ERP — QAYTARISH, BRAK, INVENTARIZATSIYA, DELIVERY,
-- XABARNOMALAR, SUPPLIER PERFORMANCE
--
-- BU FAYLDA IKKITA OLDINGI FUNKSIYA KENGAYTIRILADI (CREATE OR REPLACE):
--   - receive_stock_batch() -> endi p_movement_reason parametrini
--     qabul qiladi (qaytarish uchun reason='qaytarish' kerak edi,
--     avval faqat kirim/PO holatlari bor edi)
--   - receive_purchase_order() -> va'da qilingan audit_logs yozuvi
--     endi qo'shildi (003-modulda audit_logs jadvali hali yo'q edi)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ENUM TIPLARI
-- ---------------------------------------------------------------------
create type inventory_count_status as enum ('open', 'closed');
create type delivery_status        as enum ('pending', 'assigned', 'picked_up', 'in_transit', 'delivered', 'returned', 'failed');
create type notification_type      as enum ('low_stock', 'expiring_batch', 'new_order', 'shift_closed', 'daily_report', 'other');
create type notification_channel   as enum ('telegram', 'email', 'dashboard', 'sms');

-- =====================================================================
-- 2. receive_stock_batch() NI KENGAYTIRISH (backward-compatible)
--    Yangi p_movement_reason parametri OXIRIGA qo'shildi — mavjud
--    chaqiruvlar (receive_purchase_order ichida) hech narsa o'zgartirmasdan
--    ishlashda davom etadi (default null -> eski mantiq ishlaydi).
-- =====================================================================
create or replace function receive_stock_batch(
  p_product_id        uuid,
  p_warehouse_id       uuid,
  p_quantity           numeric,
  p_cost_price         numeric,
  p_lot_number         text default null,
  p_batch_number       text default null,
  p_manufacture_date   date default null,
  p_expiration_date    date default null,
  p_supplier_id        uuid default null,
  p_purchase_order_id  uuid default null,
  p_created_by         uuid default null,
  p_movement_reason    movement_reason default null   -- # YANGI
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
  v_reason movement_reason;
begin
  if p_quantity <= 0 then
    raise exception 'Kirim miqdori musbat bo''lishi kerak';
  end if;

  insert into stock_batches (
    product_id, warehouse_id, lot_number, batch_number,
    manufacture_date, expiration_date, supplier_id, purchase_order_id,
    cost_price, initial_quantity, remaining_quantity, created_by
  ) values (
    p_product_id, p_warehouse_id, p_lot_number, p_batch_number,
    p_manufacture_date, p_expiration_date, p_supplier_id, p_purchase_order_id,
    p_cost_price, p_quantity, p_quantity, p_created_by
  )
  returning id into v_batch_id;

  v_reason := coalesce(
    p_movement_reason,
    case when p_purchase_order_id is not null then 'yetkazib_beruvchidan' else 'boshqa' end
  );

  insert into stock_movements (
    product_id, warehouse_id, batch_id, type, reason,
    quantity, related_po_id, supplier_id, created_by
  ) values (
    p_product_id, p_warehouse_id, v_batch_id, 'kirim', v_reason,
    p_quantity, p_purchase_order_id, p_supplier_id, p_created_by
  );

  perform recalculate_warehouse_stock(p_product_id, p_warehouse_id);

  return v_batch_id;
end;
$$;

-- =====================================================================
-- 3. receive_purchase_order() -- VA'DA QILINGAN AUDIT LOG QO'SHILDI
-- =====================================================================
create or replace function receive_purchase_order(
  p_purchase_order_id uuid,
  p_received_by uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  po record;
  item record;
begin
  select * into po from purchase_orders where id = p_purchase_order_id for update;

  if po is null then
    raise exception 'Purchase order topilmadi: %', p_purchase_order_id;
  end if;
  if po.status = 'received' then
    raise exception 'Bu purchase order allaqachon qabul qilingan: %', p_purchase_order_id;
  end if;
  if po.status = 'cancelled' then
    raise exception 'Bekor qilingan purchase orderni qabul qilib bo''lmaydi: %', p_purchase_order_id;
  end if;

  for item in
    select * from purchase_order_items where purchase_order_id = p_purchase_order_id
  loop
    perform receive_stock_batch(
      p_product_id        => item.product_id,
      p_warehouse_id       => po.warehouse_id,
      p_quantity           => item.quantity,
      p_cost_price         => item.unit_cost,
      p_lot_number         => item.lot_number,
      p_batch_number       => item.batch_number,
      p_manufacture_date   => item.manufacture_date,
      p_expiration_date    => item.expiration_date,
      p_supplier_id        => po.supplier_id,
      p_purchase_order_id  => po.id,
      p_created_by         => p_received_by
    );
  end loop;

  update purchase_orders
    set status = 'received', received_at = now()
    where id = p_purchase_order_id;

  -- # YANGI: 003-modulda deferred qoldirilgan audit yozuvi
  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('purchase_orders', p_purchase_order_id, 'receive',
    jsonb_build_object('warehouse_id', po.warehouse_id, 'supplier_id', po.supplier_id),
    p_received_by);
end;
$$;

-- =====================================================================
-- 4. PURCHASE ORDER BEKOR QILISH
-- =====================================================================
create or replace function cancel_purchase_order(p_po_id uuid, p_cancelled_by uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  po record;
begin
  select * into po from purchase_orders where id = p_po_id for update;

  if po is null then
    raise exception 'Purchase order topilmadi: %', p_po_id;
  end if;
  if po.status = 'received' then
    raise exception 'Qabul qilingan purchase orderni bekor qilib bo''lmaydi';
  end if;

  update purchase_orders set status = 'cancelled' where id = p_po_id;

  insert into audit_logs (table_name, record_id, action, old_data, user_id)
  values ('purchase_orders', p_po_id, 'cancel',
    jsonb_build_object('previous_status', po.status), p_cancelled_by);
end;
$$;

-- =====================================================================
-- 5. QAYTARISH (RETURNS)
--    order_item_id'ga bog'lanadi (product_id emas) — shu orqali "sotilgan
--    miqdordan ko'p qaytarilmasin" cheklovi aniq va ishonchli tekshiriladi.
-- =====================================================================
create table returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  order_item_id uuid not null references order_items(id),
  product_id uuid not null references products(id),
  warehouse_id uuid not null references warehouses(id),
  quantity numeric(12,2) not null check (quantity > 0),
  reason text,
  is_resellable boolean not null default true,
  refund_amount numeric(12,2) not null default 0 check (refund_amount >= 0),
  channel order_channel not null,
  processed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_returns_order on returns(order_id);
create index idx_returns_order_item on returns(order_item_id);
create index idx_returns_product_wh on returns(product_id, warehouse_id);

create or replace function process_return(
  p_order_item_id       uuid,
  p_quantity            numeric,
  p_reason              text,
  p_is_resellable       boolean,
  p_refund_amount       numeric default 0,
  p_refund_payment_type payment_type default 'naqd',
  p_processed_by        uuid default null,
  p_serial_number       text default null    -- ixtiyoriy: serial-tracking mahsulotlar uchun
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  oi record;
  o record;
  v_already_returned numeric(12,2);
  v_return_id uuid;
  v_batch_id uuid;
begin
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

  -- ombor kirimi: original sotuv tannarxi bilan yangi (kichik) batch
  v_batch_id := receive_stock_batch(
    p_product_id       => oi.product_id,
    p_warehouse_id      => o.warehouse_id,
    p_quantity          => p_quantity,
    p_cost_price        => oi.cost_price,
    p_created_by        => p_processed_by,
    p_movement_reason   => 'qaytarish'
  );

  if not p_is_resellable then
    -- sotilmaydigan holatda: yangi batch darhol BRAK sifatida chiqariladi
    -- (FIFO orqali emas — aynan shu qaytgan partiyadan, boshqa eski
    -- batch'larga tegilmaydi)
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
$$;

-- =====================================================================
-- 6. BRAK (DEFECTS)
--    consume_stock_fifo_fefo()ni QAYTA ISHLATADI — kod takrorlanmaydi.
-- =====================================================================
create table defects (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  warehouse_id uuid not null references warehouses(id),
  quantity numeric(12,2) not null check (quantity > 0),
  reason text,
  cost_loss numeric(12,2) not null default 0 check (cost_loss >= 0),
  found_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_defects_product_wh on defects(product_id, warehouse_id);
create index idx_defects_created_at on defects(created_at);

create or replace function process_defect(
  p_product_id    uuid,
  p_warehouse_id  uuid,
  p_quantity      numeric,
  p_reason        text,
  p_found_by      uuid default null,
  p_serial_number text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_defect_id uuid;
  v_cost numeric(12,2);
begin
  -- consume_stock_fifo_fefo() (003-modul) qayta ishlatiladi — bu yerda
  -- FIFO/FEFO mantig'ini takrorlash keraksiz murakkablik bo'lardi
  v_cost := consume_stock_fifo_fefo(p_product_id, p_warehouse_id, p_quantity, 'brak', null, p_found_by);

  insert into defects (product_id, warehouse_id, quantity, reason, cost_loss, found_by)
  values (p_product_id, p_warehouse_id, p_quantity, p_reason, v_cost, p_found_by)
  returning id into v_defect_id;

  if p_serial_number is not null then
    update product_serials
      set status = 'defective', order_item_id = null
      where serial_number = p_serial_number and product_id = p_product_id;
  end if;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('defects', v_defect_id, 'insert',
    jsonb_build_object('product_id', p_product_id, 'quantity', p_quantity, 'cost_loss', v_cost),
    p_found_by);

  return v_defect_id;
end;
$$;

-- =====================================================================
-- 7. INVENTARIZATSIYA (Inventory Counts)
-- =====================================================================
create table inventory_counts (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references warehouses(id),
  status inventory_count_status not null default 'open',
  started_by uuid references profiles(id),
  closed_by uuid references profiles(id),
  started_at timestamptz not null default now(),
  closed_at timestamptz,

  constraint chk_count_closed_after_started check (closed_at is null or closed_at > started_at)
);

-- bir omborda bir vaqtda faqat bitta OCHIQ inventarizatsiya bo'lishi mumkin
create unique index idx_one_open_count_per_warehouse on inventory_counts(warehouse_id) where status = 'open';

create table inventory_count_items (
  id uuid primary key default gen_random_uuid(),
  inventory_count_id uuid not null references inventory_counts(id) on delete cascade,
  product_id uuid not null references products(id),
  expected_quantity numeric(12,2) not null,
  counted_quantity numeric(12,2),
  difference numeric(12,2) generated always as (counted_quantity - expected_quantity) stored,
  counted_by uuid references profiles(id),
  counted_at timestamptz,

  unique (inventory_count_id, product_id)
);

create index idx_count_items_count on inventory_count_items(inventory_count_id);

create or replace function open_inventory_count(p_warehouse_id uuid, p_started_by uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count_id uuid;
begin
  insert into inventory_counts (warehouse_id, started_by)
  values (p_warehouse_id, p_started_by)
  returning id into v_count_id;

  -- joriy holatni "kutilayotgan miqdor" sifatida suratga olamiz
  insert into inventory_count_items (inventory_count_id, product_id, expected_quantity)
  select v_count_id, ws.product_id, ws.total_quantity
  from warehouse_stock ws
  where ws.warehouse_id = p_warehouse_id;

  return v_count_id;
end;
$$;

create or replace function record_inventory_count_item(
  p_count_id uuid,
  p_product_id uuid,
  p_counted_quantity numeric,
  p_counted_by uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into inventory_count_items (inventory_count_id, product_id, expected_quantity, counted_quantity, counted_by, counted_at)
  values (p_count_id, p_product_id, 0, p_counted_quantity, p_counted_by, now())
  on conflict (inventory_count_id, product_id)
    do update set counted_quantity = p_counted_quantity, counted_by = p_counted_by, counted_at = now();
end;
$$;

create or replace function close_inventory_count(p_count_id uuid, p_closed_by uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cnt record;
  item record;
  v_diff numeric(12,2);
begin
  select * into cnt from inventory_counts where id = p_count_id for update;

  if cnt is null or cnt.status <> 'open' then
    raise exception 'Inventarizatsiya topilmadi yoki allaqachon yopilgan: %', p_count_id;
  end if;

  for item in
    select * from inventory_count_items
    where inventory_count_id = p_count_id and counted_quantity is not null
    order by product_id
  loop
    v_diff := item.counted_quantity - item.expected_quantity;

    if v_diff > 0 then
      -- ombordan ko'proq topildi -> kirim (yangi tuzatuvchi batch)
      perform receive_stock_batch(
        p_product_id      => item.product_id,
        p_warehouse_id     => cnt.warehouse_id,
        p_quantity         => v_diff,
        p_cost_price       => (select cost_price from products where id = item.product_id),
        p_created_by       => p_closed_by,
        p_movement_reason  => 'inventarizatsiya'
      );
    elsif v_diff < 0 then
      -- kam topildi -> chiqim (FIFO/FEFO orqali)
      perform consume_stock_fifo_fefo(
        item.product_id, cnt.warehouse_id, abs(v_diff), 'inventarizatsiya', null, p_closed_by
      );
    end if;
  end loop;

  update inventory_counts
    set status = 'closed', closed_by = p_closed_by, closed_at = now()
    where id = p_count_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('inventory_counts', p_count_id, 'close',
    jsonb_build_object('warehouse_id', cnt.warehouse_id), p_closed_by);
end;
$$;

-- =====================================================================
-- 8. DELIVERY (Kuryer / Yetkazib berish)
-- =====================================================================
create table deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  courier_name text,
  courier_phone text,
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  tracking_number text,
  status delivery_status not null default 'pending',
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_deliveries_order on deliveries(order_id);
create index idx_deliveries_status on deliveries(status);

create trigger trg_deliveries_updated_at before update on deliveries for each row execute function set_updated_at();

-- Delivery holatini yangilash — 'delivered' bo'lsa order fulfillment bilan
-- SINXRON ishlaydi (update_order_fulfillment() 003-modulda yozilgan,
-- shu yerda qayta ishlatiladi — kod takrorlanmaydi)
create or replace function update_delivery_status(
  p_delivery_id uuid,
  p_new_status delivery_status,
  p_changed_by uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
begin
  select * into d from deliveries where id = p_delivery_id for update;
  if d is null then
    raise exception 'Delivery topilmadi: %', p_delivery_id;
  end if;

  update deliveries
    set status = p_new_status,
        delivered_at = case when p_new_status = 'delivered' then now() else delivered_at end
    where id = p_delivery_id;

  if p_new_status = 'delivered' then
    perform update_order_fulfillment(d.order_id, 'delivered', p_changed_by);
  elsif p_new_status = 'in_transit' then
    perform update_order_fulfillment(d.order_id, 'shipped', p_changed_by);
  end if;
end;
$$;

-- =====================================================================
-- 9. XABARNOMALAR (Notifications) — Telegram/SMS/Dashboard uchun umumiy
-- =====================================================================
create table notifications (
  id uuid primary key default gen_random_uuid(),
  type notification_type not null,
  channel notification_channel not null default 'dashboard',
  title text not null,
  payload jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_notifications_unread on notifications(is_read) where not is_read;
create index idx_notifications_type on notifications(type);

-- ---------------------------------------------------------------------
-- 9.1 Kam qolgan mahsulot view'i (002-modulda rejalashtirilgan, lekin
--     yangi ko'p-ombor sxemasiga moslab shu yerda YARATILMOQDA — bu
--     avvalgi qoldiq bo'shlig'ini yopadi)
-- ---------------------------------------------------------------------
create or replace view v_low_stock as
select ws.product_id, ws.warehouse_id, p.sku, p.name_i18n, ws.total_quantity, ws.min_quantity
from warehouse_stock ws
join products p on p.id = ws.product_id
where ws.total_quantity <= ws.min_quantity and p.deleted_at is null;

-- ---------------------------------------------------------------------
-- 9.2 Kam qolgan mahsulot uchun xabarnoma yaratish (pg_cron orqali
--     kunlik chaqiriladi, yoki qo'lda)
-- ---------------------------------------------------------------------
create or replace function check_low_stock()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  for r in select * from v_low_stock loop
    insert into notifications (type, channel, title, payload)
    values (
      'low_stock', 'dashboard',
      'Kam qoldiq: ' || coalesce(r.name_i18n->>'uz', r.sku),
      jsonb_build_object('product_id', r.product_id, 'warehouse_id', r.warehouse_id,
        'total_quantity', r.total_quantity, 'min_quantity', r.min_quantity)
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 9.3 Muddati tugayotgan partiyalar uchun xabarnoma (30/15/7/1 kun)
-- ---------------------------------------------------------------------
create or replace function check_expiring_batches()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b record;
begin
  for b in
    select sb.id, sb.product_id, sb.expiration_date, sb.remaining_quantity, p.name_i18n, p.sku
    from stock_batches sb
    join products p on p.id = sb.product_id
    where sb.remaining_quantity > 0
      and sb.expiration_date is not null
      and (sb.expiration_date - current_date) in (30, 15, 7, 1)
  loop
    insert into notifications (type, channel, title, payload)
    values (
      'expiring_batch', 'dashboard',
      'Muddati tugamoqda: ' || coalesce(b.name_i18n->>'uz', b.sku),
      jsonb_build_object('batch_id', b.id, 'product_id', b.product_id,
        'expiration_date', b.expiration_date, 'remaining_quantity', b.remaining_quantity)
    );
  end loop;
end;
$$;

-- =====================================================================
-- 10. SUPPLIER PERFORMANCE VIEW
-- =====================================================================
create or replace view v_supplier_performance as
select
  s.id as supplier_id,
  s.name,
  count(po.id) filter (where po.status = 'received') as total_received_orders,
  count(po.id) filter (
    where po.status = 'received' and po.expected_date is not null and po.received_at::date <= po.expected_date
  ) as on_time_orders,
  round(
    100.0 * count(po.id) filter (
      where po.status = 'received' and po.expected_date is not null and po.received_at::date <= po.expected_date
    ) / nullif(count(po.id) filter (where po.status = 'received' and po.expected_date is not null), 0),
    2
  ) as on_time_percent,
  round(
    avg(extract(epoch from (po.received_at - po.created_at)) / 86400.0) filter (where po.status = 'received'),
    1
  ) as avg_lead_time_days
from suppliers s
left join purchase_orders po on po.supplier_id = s.id
group by s.id, s.name;

-- =====================================================================
-- MUHIM ESLATMALAR
-- =====================================================================
-- 1) `returns` — `order_item_id`ga bog'langan (product_id emas), shu orqali
--    "sotilgan miqdordan ko'p qaytarilmasin" DB darajasida ishonchli
--    tekshiriladi (ilova xato qilsa ham).
--
-- 2) `process_defect()` va inventarizatsiyaning "kam topilgan" holati
--    `consume_stock_fifo_fefo()`ni QAYTA ISHLATADI — hech qanday yangi
--    FIFO/FEFO mantig'i yozilmadi (kod takrorlanmaslik tamoyili saqlandi).
--
-- 3) `check_low_stock()` va `check_expiring_batches()` — hozircha faqat
--    `notifications` jadvaliga yozadi. Telegram/SMS orqali haqiqiy
--    yuborish — Next.js/Edge Function tomonidagi ish (bu funksiyalar
--    `pg_cron` orqali kunlik chaqiriladi deb rejalashtirilgan).
--
-- 4) Keyingi fayl: 006_functions_triggers.sql
--    (price_change_requests guard trigger, bundle rekursiv chuqurlik
--     nazorati, accounting_periods immutability, umumiy audit trigger)
-- =====================================================================
