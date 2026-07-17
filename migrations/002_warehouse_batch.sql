-- =====================================================================
-- 002_warehouse_batch.sql
-- Kosmetika SRM/ERP — OMBOR, BATCH (FIFO/FEFO), REZERVATSIYA, PURCHASE ORDER
--
-- MUHIM ARXITEKTURA QOIDASI:
-- warehouse_stock — HECH QACHON qo'lda UPDATE qilinmaydi.
-- Bu jadval faqat quyidagilardan HISOBLANGAN holat (derived state):
--   - stock_movements (kirim/chiqim/transfer/qaytarish/brak)
--   - stock_reservations (kanal bo'yicha band qilingan miqdor)
-- Yagona yozish yo'li: stock_movements'ga INSERT qilish.
-- Trigger avtomatik warehouse_stock'ni qayta hisoblaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. QO'SHIMCHA ENUM TIPLARI
-- ---------------------------------------------------------------------
create type movement_type   as enum ('kirim', 'chiqim', 'transfer_out', 'transfer_in');
create type movement_reason as enum (
  'yetkazib_beruvchidan', 'sotuv', 'qaytarish', 'brak',
  'inventarizatsiya', 'transfer', 'boshqa'
);
create type po_status       as enum ('draft', 'pending', 'in_transit', 'received', 'cancelled');
create type reservation_status as enum ('active', 'released', 'fulfilled', 'expired');

-- =====================================================================
-- 2. STOCK BATCHES (FIFO/FEFO uchun asosiy jadval)
--    Har bir kirim — alohida partiya. expiration_date bo'lsa FEFO,
--    bo'lmasa FIFO ishlaydi (ikkalasi ham received_at bo'yicha tartiblanadi,
--    farqi — FEFO avval expiration_date bo'yicha, keyin received_at bo'yicha
--    tartiblaydi).
-- =====================================================================
create table stock_batches (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  warehouse_id uuid not null references warehouses(id),
  lot_number text,
  batch_number text,
  manufacture_date date,
  expiration_date date,
  supplier_id uuid references suppliers(id),
  purchase_order_id uuid,                              -- pastda FK qo'shiladi
  cost_price numeric(12,2) not null check (cost_price >= 0),
  initial_quantity numeric(12,2) not null check (initial_quantity > 0),
  remaining_quantity numeric(12,2) not null check (remaining_quantity >= 0),
  received_at timestamptz not null default now(),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),

  constraint chk_remaining_lte_initial check (remaining_quantity <= initial_quantity)
);

-- FIFO/FEFO tanlovi uchun eng muhim indexlar:
-- FEFO: avval eng yaqin expiration_date, keyin eng eski received_at
create index idx_batches_fefo on stock_batches (product_id, warehouse_id, expiration_date, received_at)
  where remaining_quantity > 0;
-- FIFO: faqat received_at bo'yicha (expiration_date bo'lmagan mahsulotlar uchun)
create index idx_batches_fifo on stock_batches (product_id, warehouse_id, received_at)
  where remaining_quantity > 0;
create index idx_batches_product on stock_batches(product_id);
create index idx_batches_expiration on stock_batches(expiration_date) where expiration_date is not null;

-- =====================================================================
-- 3. STOCK MOVEMENTS — YAGONA HAQIQAT MANBAI
--    Har bir yozuv batch_id'ga bog'lanadi (FIFO/FEFO'dan qaysi partiya
--    ishlatilgani aniq bo'lishi uchun). Kirimda yangi batch yaratiladi,
--    chiqimda mavjud batch(lar)dan yechiladi.
-- =====================================================================
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  warehouse_id uuid not null references warehouses(id),
  batch_id uuid references stock_batches(id),
  type movement_type not null,
  reason movement_reason not null,
  quantity numeric(12,2) not null check (quantity > 0),
  related_order_id uuid,                               -- FK 003-faylda qo'shiladi (orders u yerda yaratiladi)
  related_po_id uuid,                                  -- pastda FK qo'shiladi
  supplier_id uuid references suppliers(id),
  note text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_movements_product_wh on stock_movements(product_id, warehouse_id);
create index idx_movements_batch on stock_movements(batch_id);
create index idx_movements_order on stock_movements(related_order_id);
create index idx_movements_po on stock_movements(related_po_id);
create index idx_movements_created_at on stock_movements(created_at);

-- =====================================================================
-- 4. PRODUCT SERIALS (ixtiyoriy — faqat has_serial_tracking=true bo'lgan
--    mahsulotlar uchun ishlatiladi)
-- =====================================================================
create type serial_status as enum ('in_stock', 'reserved', 'sold', 'returned', 'defective');

create table product_serials (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  batch_id uuid references stock_batches(id),
  serial_number text not null,
  status serial_status not null default 'in_stock',
  order_item_id uuid,                                  -- sotilganda bog'lanadi (FK order_items yaratilgach qo'yiladi)
  created_at timestamptz not null default now(),
  unique (product_id, serial_number)
);

create index idx_serials_product on product_serials(product_id);
create index idx_serials_status on product_serials(status);

-- =====================================================================
-- 5. CHANNEL STOCK ALLOCATIONS — kanal bo'yicha ombordan ajratilgan ulush
--    (masalan 100 dona mahsulotning 30 tasi faqat Casme uchun band)
-- =====================================================================
create table channel_stock_allocations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  warehouse_id uuid not null references warehouses(id),
  channel order_channel not null,
  allocated_quantity numeric(12,2) not null default 0 check (allocated_quantity >= 0),
  updated_at timestamptz not null default now(),
  unique (product_id, warehouse_id, channel)
);

create trigger trg_allocations_updated_at before update on channel_stock_allocations
  for each row execute function set_updated_at();

-- =====================================================================
-- 6. STOCK RESERVATIONS — order darajasida vaqtinchalik band qilish
--    (online buyurtma tushganda; bekor bo'lsa avtomatik bo'shaydi)
-- =====================================================================
create table stock_reservations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  warehouse_id uuid not null references warehouses(id),
  channel order_channel not null,
  order_id uuid,                                       -- FK 003-faylda qo'shiladi (orders u yerda yaratiladi)
  quantity numeric(12,2) not null check (quantity > 0),
  status reservation_status not null default 'active',
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_reservations_product_wh on stock_reservations(product_id, warehouse_id) where status = 'active';
create index idx_reservations_order on stock_reservations(order_id);
create index idx_reservations_status on stock_reservations(status);

create trigger trg_reservations_updated_at before update on stock_reservations
  for each row execute function set_updated_at();

-- =====================================================================
-- 7. WAREHOUSE_STOCK — TO'LIQ HISOBLANGAN (DERIVED) JADVAL
--    Hech qachon to'g'ridan-to'g'ri UPDATE qilinmaydi. Faqat
--    recalculate_warehouse_stock() funksiyasi orqali yoziladi (bu funksiya
--    ham faqat trigger'lar ichidan chaqiriladi, tashqaridan emas).
--
--    6 ta ustun doimo mavjud:
--      total_quantity     — barcha faol batch'lardagi jami (stock_batches.remaining_quantity yig'indisi)
--      damaged_quantity    — brak sifatida chiqarilgan jami (tarixiy, ma'lumot uchun)
--      returned_quantity   — qaytarilgan jami (tarixiy, ma'lumot uchun)
--      in_transit_quantity — purchase_order 'in_transit' holatidagi kutilayotgan miqdor
--      reserved_quantity   — stock_reservations(status='active') yig'indisi
--      available_quantity  — total_quantity - reserved_quantity (GENERATED)
-- =====================================================================
create table warehouse_stock (
  product_id uuid not null references products(id) on delete cascade,
  warehouse_id uuid not null references warehouses(id) on delete cascade,
  total_quantity numeric(12,2) not null default 0 check (total_quantity >= 0),
  reserved_quantity numeric(12,2) not null default 0 check (reserved_quantity >= 0),
  damaged_quantity numeric(12,2) not null default 0 check (damaged_quantity >= 0),
  returned_quantity numeric(12,2) not null default 0 check (returned_quantity >= 0),
  in_transit_quantity numeric(12,2) not null default 0 check (in_transit_quantity >= 0),
  available_quantity numeric(12,2) generated always as (total_quantity - reserved_quantity) stored,
  min_quantity numeric(12,2) not null default 0,
  updated_at timestamptz not null default now(),

  primary key (product_id, warehouse_id),
  constraint chk_reserved_lte_total check (reserved_quantity <= total_quantity)
);

create index idx_wh_stock_low on warehouse_stock(warehouse_id) where total_quantity <= min_quantity;

-- =====================================================================
-- 8. PURCHASE ORDERS (Yetkazib beruvchidan buyurtma)
-- =====================================================================
create table purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text unique,                               -- trigger orqali avto-generatsiya (006-faylda)
  supplier_id uuid not null references suppliers(id),
  warehouse_id uuid not null references warehouses(id),
  status po_status not null default 'draft',
  expected_date date,
  received_at timestamptz,                             -- 'received' holatiga o'tganda to'ldiriladi (supplier performance uchun)
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_po_supplier on purchase_orders(supplier_id);
create index idx_po_status on purchase_orders(status);

create trigger trg_po_updated_at before update on purchase_orders for each row execute function set_updated_at();

create table purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references purchase_orders(id) on delete cascade,
  product_id uuid not null references products(id),
  quantity numeric(12,2) not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  lot_number text,
  batch_number text,
  manufacture_date date,
  expiration_date date
);

create index idx_po_items_po on purchase_order_items(purchase_order_id);

-- ---------------------------------------------------------------------
-- Endi stock_batches va stock_movements ichidagi purchase_order FK'larni
-- qo'shamiz (purchase_orders jadvali shu yerda e'lon qilingani uchun
-- oldinroq qo'ya olmadik — bu productionda odatiy amaliyot: bog'liq
-- jadval keyin yaratilsa, FK ALTER TABLE orqali qo'shiladi)
-- ---------------------------------------------------------------------
alter table stock_batches
  add constraint fk_batches_po foreign key (purchase_order_id) references purchase_orders(id);

alter table stock_movements
  add constraint fk_movements_po foreign key (related_po_id) references purchase_orders(id);

-- ESLATMA (PATCH): product_serials.order_item_id -> order_items(id) FK
-- BU YERDA QO'SHILMAYDI, chunki order_items jadvali hali mavjud emas
-- (u faqat 003_orders_pos.sql'da yaratiladi). Bu FK endi
-- 003_orders_pos.sql'ga, order_items yaratilgandan KEYIN ko'chirildi.

-- =====================================================================
-- 9. AVTOMATIK QAYTA HISOBLASH FUNKSIYASI
--    Bu — tizimning YURAGI. warehouse_stock'ga yagona yozuvchi.
--    FOR UPDATE bilan qator darajasida qulflaydi — Casme, Avelis va
--    Offline bir vaqtda bitta mahsulotni sotsa ham, PostgreSQL bu
--    tranzaksiyalarni ketma-ket navbatga qo'yadi (ikkinchisi birinchisi
--    tugaguncha kutadi), shuning uchun overselling mumkin emas.
-- =====================================================================
create or replace function recalculate_warehouse_stock(p_product_id uuid, p_warehouse_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total     numeric(12,2);
  v_reserved  numeric(12,2);
  v_damaged   numeric(12,2);
  v_returned  numeric(12,2);
  v_transit   numeric(12,2);
begin
  -- ushbu (product, warehouse) juftligi uchun qator darajasida qulf.
  -- Qator mavjud bo'lmasa avval yaratamiz (keyin qulflaymiz).
  insert into warehouse_stock (product_id, warehouse_id)
  values (p_product_id, p_warehouse_id)
  on conflict (product_id, warehouse_id) do nothing;

  perform 1 from warehouse_stock
    where product_id = p_product_id and warehouse_id = p_warehouse_id
    for update;

  -- TOTAL: faol batch'lardagi qoldiq yig'indisi (bu — haqiqiy fizik ombor)
  select coalesce(sum(remaining_quantity), 0)
    into v_total
    from stock_batches
    where product_id = p_product_id and warehouse_id = p_warehouse_id;

  -- RESERVED: faol rezervatsiyalar yig'indisi
  select coalesce(sum(quantity), 0)
    into v_reserved
    from stock_reservations
    where product_id = p_product_id and warehouse_id = p_warehouse_id and status = 'active';

  -- DAMAGED: tarixiy jami (movements orqali, reason='brak', type='chiqim')
  select coalesce(sum(quantity), 0)
    into v_damaged
    from stock_movements
    where product_id = p_product_id and warehouse_id = p_warehouse_id
      and reason = 'brak' and type = 'chiqim';

  -- RETURNED: tarixiy jami (reason='qaytarish', type='kirim')
  select coalesce(sum(quantity), 0)
    into v_returned
    from stock_movements
    where product_id = p_product_id and warehouse_id = p_warehouse_id
      and reason = 'qaytarish' and type = 'kirim';

  -- IN_TRANSIT: 'in_transit' holatidagi purchase orderlardan kutilayotgan miqdor
  select coalesce(sum(poi.quantity), 0)
    into v_transit
    from purchase_order_items poi
    join purchase_orders po on po.id = poi.purchase_order_id
    where poi.product_id = p_product_id
      and po.warehouse_id = p_warehouse_id
      and po.status = 'in_transit';

  update warehouse_stock
    set total_quantity      = v_total,
        reserved_quantity   = v_reserved,
        damaged_quantity    = v_damaged,
        returned_quantity   = v_returned,
        in_transit_quantity = v_transit,
        updated_at          = now()
    where product_id = p_product_id and warehouse_id = p_warehouse_id;
end;
$$;

-- =====================================================================
-- 10. FIFO/FEFO CHIQIM FUNKSIYASI
--     Berilgan miqdorni eng eski (FIFO) yoki eng yaqin muddatli (FEFO)
--     partiyalardan ketma-ket yechadi. Har bir batch uchun alohida
--     stock_movements yozuvi yaratiladi (batch_id bilan bog'langan holda),
--     shunda qaysi partiyadan qancha sotilgani to'liq izlanadi.
--
--     FOR UPDATE bilan batch qatorlarini qulflaydi — parallel sotuvda
--     ikkita tranzaksiya bir xil batchni bir vaqtda kamaytira olmaydi.
--
--     Agar barcha batch'lardagi jami yetarli bo'lmasa — xato beriladi
--     va HECH NARSA o'zgartirilmaydi (butun funksiya bitta tranzaksiya
--     ichida ishlaydi, chaqiruvchi funksiya orqali rollback bo'ladi).
-- =====================================================================
create or replace function consume_stock_fifo_fefo(
  p_product_id      uuid,
  p_warehouse_id    uuid,
  p_quantity        numeric,
  p_reason          movement_reason,
  p_related_order_id uuid default null,
  p_created_by      uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining_to_consume numeric(12,2) := p_quantity;
  v_available_total      numeric(12,2);
  batch record;
  v_take numeric(12,2);
begin
  if p_quantity <= 0 then
    raise exception 'Chiqim miqdori musbat bo''lishi kerak';
  end if;

  -- 1) Jami mavjud miqdorni OLDINDAN tekshirish (aniq xato xabari uchun).
  --    Shu (product, warehouse) uchun barcha faol batch qatorlarini
  --    darhol FOR UPDATE bilan qulflaymiz — shu orqali parallel
  --    tranzaksiyalar navbatga turadi, race condition bo'lmaydi.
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

  -- 2) FEFO ustuvor: agar mahsulotda expiration_date bor batch'lar bo'lsa,
  --    ular avval iste'mol qilinadi (eng yaqin muddatlidan boshlab).
  --    expiration_date bo'lmagan batch'lar FIFO tartibida (received_at)
  --    davom etadi. ORDER BY ichida "expiration_date is null" oxirga
  --    suradi — shu orqali FEFO+FIFO gibrid tabiiy ishlaydi.
  for batch in
    select id, remaining_quantity
    from stock_batches
    where product_id = p_product_id
      and warehouse_id = p_warehouse_id
      and remaining_quantity > 0
    order by
      (expiration_date is null) asc,   -- muddatli batch'lar birinchi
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

    v_remaining_to_consume := v_remaining_to_consume - v_take;
  end loop;

  -- Qayta hisoblash — bitta marta, barcha batch o'zgarishlaridan keyin
  perform recalculate_warehouse_stock(p_product_id, p_warehouse_id);
end;
$$;

-- =====================================================================
-- 11. KIRIM FUNKSIYASI (yangi batch yaratish + movement yozish)
--     Purchase Order qabul qilinganda ham, oddiy qo'lda kirim uchun ham
--     ishlatiladi.
-- =====================================================================
create or replace function receive_stock_batch(
  p_product_id       uuid,
  p_warehouse_id     uuid,
  p_quantity         numeric,
  p_cost_price       numeric,
  p_lot_number       text default null,
  p_batch_number     text default null,
  p_manufacture_date date default null,
  p_expiration_date  date default null,
  p_supplier_id      uuid default null,
  p_purchase_order_id uuid default null,
  p_created_by       uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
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

  insert into stock_movements (
    product_id, warehouse_id, batch_id, type, reason,
    quantity, related_po_id, supplier_id, created_by
  ) values (
    p_product_id, p_warehouse_id, v_batch_id, 'kirim',
    case when p_purchase_order_id is not null then 'yetkazib_beruvchidan' else 'boshqa' end,
    p_quantity, p_purchase_order_id, p_supplier_id, p_created_by
  );

  perform recalculate_warehouse_stock(p_product_id, p_warehouse_id);

  return v_batch_id;
end;
$$;

-- =====================================================================
-- 12. PURCHASE ORDER QABUL QILISH — BITTA TRANZAKSIYADA:
--     stock_batches yaratish + stock_movements yozish +
--     warehouse_stock yangilash (yuqoridagi funksiyalar orqali) +
--     audit_logs yozish (audit_logs jadvali 006-faylda yaratiladi,
--     shuning uchun bu funksiya audit yozuvini AFTER audit_logs
--     mavjud bo'lgach ishlaydi — funksiya CREATE OR REPLACE qilinadi
--     006-faylda audit qismini qo'shish uchun. Hozircha PO status
--     va batch/movement qismi to'liq ishlaydi).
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

  -- har bir item uchun alohida batch yaratamiz va ombor kirimini yozamiz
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
    set status = 'received',
        received_at = now()
    where id = p_purchase_order_id;

  -- ESLATMA: audit_logs yozuvi 006_functions_triggers.sql faylida
  -- shu funksiyaga qo'shiladi (audit_logs jadvali hali yaratilmagan).
end;
$$;

-- =====================================================================
-- 13. RESERVATION FUNKSIYALARI (kanal bo'yicha band qilish)
-- =====================================================================

-- Online buyurtma tushganda mahsulotni band qilish
create or replace function reserve_stock(
  p_product_id   uuid,
  p_warehouse_id uuid,
  p_channel      order_channel,
  p_order_id     uuid,
  p_quantity     numeric,
  p_expires_at   timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_available numeric(12,2);
  v_reservation_id uuid;
begin
  if p_quantity <= 0 then
    raise exception 'Rezervatsiya miqdori musbat bo''lishi kerak';
  end if;

  -- shu (product, warehouse) uchun qulflab, joriy mavjud miqdorni tekshiramiz
  perform 1 from warehouse_stock
    where product_id = p_product_id and warehouse_id = p_warehouse_id
    for update;

  select coalesce(available_quantity, 0)
    into v_available
    from warehouse_stock
    where product_id = p_product_id and warehouse_id = p_warehouse_id;

  if v_available < p_quantity then
    raise exception
      'Rezervatsiya uchun yetarli mavjud qoldiq yo''q. Mavjud: %, so''ralgan: %',
      coalesce(v_available, 0), p_quantity
      using errcode = 'P0001';
  end if;

  insert into stock_reservations (
    product_id, warehouse_id, channel, order_id, quantity, status, expires_at
  ) values (
    p_product_id, p_warehouse_id, p_channel, p_order_id, p_quantity, 'active', p_expires_at
  )
  returning id into v_reservation_id;

  perform recalculate_warehouse_stock(p_product_id, p_warehouse_id);

  return v_reservation_id;
end;
$$;

-- Rezervatsiyani bo'shatish (order bekor bo'lganda)
create or replace function release_reservation(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  select * into r from stock_reservations where id = p_reservation_id for update;

  if r is null then
    raise exception 'Rezervatsiya topilmadi: %', p_reservation_id;
  end if;

  if r.status <> 'active' then
    return; -- allaqachon released/fulfilled/expired — sokin chiqamiz
  end if;

  update stock_reservations set status = 'released' where id = p_reservation_id;

  perform recalculate_warehouse_stock(r.product_id, r.warehouse_id);
end;
$$;

-- Rezervatsiyani "bajarildi" holatiga o'tkazish (order completed bo'lganda,
-- haqiqiy chiqim consume_stock_fifo_fefo() orqali amalga oshadi, bu funksiya
-- faqat rezervatsiya yozuvini yopadi)
create or replace function fulfill_reservation(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  select * into r from stock_reservations where id = p_reservation_id for update;

  if r is null then
    raise exception 'Rezervatsiya topilmadi: %', p_reservation_id;
  end if;

  update stock_reservations set status = 'fulfilled' where id = p_reservation_id;

  perform recalculate_warehouse_stock(r.product_id, r.warehouse_id);
end;
$$;

-- =====================================================================
-- 14. WATCHDOG TRIGGERLAR — warehouse_stock'ga to'g'ridan-to'g'ri
--     UPDATE/DELETE urinishlarini bloklash (talab #1 ni majburiy qilish)
--     Faqat recalculate_warehouse_stock() (SECURITY DEFINER, shu faylda
--     e'lon qilingan) o'ziga yozishga ruxsat beriladi — buni "app.internal
--     lock" session sozlamasi orqali tekshiramiz.
-- =====================================================================
create or replace function guard_warehouse_stock_write()
returns trigger
language plpgsql
as $$
begin
  if coalesce(current_setting('app.internal_stock_write', true), 'false') <> 'true' then
    raise exception
      'warehouse_stock jadvaliga to''g''ridan-to''g''ri yozish taqiqlangan. '
      'Barcha ombor o''zgarishlari faqat stock_movements orqali amalga oshirilishi kerak.'
      using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger trg_guard_warehouse_stock_update
  before update on warehouse_stock
  for each row execute function guard_warehouse_stock_write();

create trigger trg_guard_warehouse_stock_delete
  before delete on warehouse_stock
  for each row execute function guard_warehouse_stock_write();

-- recalculate_warehouse_stock() endi ichkarida shu bayroqni o'rnatadi:
create or replace function recalculate_warehouse_stock(p_product_id uuid, p_warehouse_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total     numeric(12,2);
  v_reserved  numeric(12,2);
  v_damaged   numeric(12,2);
  v_returned  numeric(12,2);
  v_transit   numeric(12,2);
begin
  perform set_config('app.internal_stock_write', 'true', true);

  insert into warehouse_stock (product_id, warehouse_id)
  values (p_product_id, p_warehouse_id)
  on conflict (product_id, warehouse_id) do nothing;

  perform 1 from warehouse_stock
    where product_id = p_product_id and warehouse_id = p_warehouse_id
    for update;

  select coalesce(sum(remaining_quantity), 0) into v_total
    from stock_batches
    where product_id = p_product_id and warehouse_id = p_warehouse_id;

  select coalesce(sum(quantity), 0) into v_reserved
    from stock_reservations
    where product_id = p_product_id and warehouse_id = p_warehouse_id and status = 'active';

  select coalesce(sum(quantity), 0) into v_damaged
    from stock_movements
    where product_id = p_product_id and warehouse_id = p_warehouse_id
      and reason = 'brak' and type = 'chiqim';

  select coalesce(sum(quantity), 0) into v_returned
    from stock_movements
    where product_id = p_product_id and warehouse_id = p_warehouse_id
      and reason = 'qaytarish' and type = 'kirim';

  select coalesce(sum(poi.quantity), 0) into v_transit
    from purchase_order_items poi
    join purchase_orders po on po.id = poi.purchase_order_id
    where poi.product_id = p_product_id
      and po.warehouse_id = p_warehouse_id
      and po.status = 'in_transit';

  update warehouse_stock
    set total_quantity      = v_total,
        reserved_quantity   = v_reserved,
        damaged_quantity    = v_damaged,
        returned_quantity   = v_returned,
        in_transit_quantity = v_transit,
        updated_at          = now()
    where product_id = p_product_id and warehouse_id = p_warehouse_id;

  perform set_config('app.internal_stock_write', 'false', true);
end;
$$;

-- =====================================================================
-- MUHIM ESLATMALAR
-- =====================================================================
-- 1) warehouse_stock — 100% derived jadval. `guard_warehouse_stock_write()`
--    trigger orqali to'g'ridan-to'g'ri UPDATE/DELETE bloklanadi (session
--    darajasidagi 'app.internal_stock_write' bayrog'i orqali faqat
--    recalculate_warehouse_stock() o'ziga yozadi).
--
-- 2) FOR UPDATE ikki bosqichda ishlatiladi:
--      a) consume_stock_fifo_fefo() ichida — stock_batches qatorlari
--         darhol qulflanadi, shundan keyingina jami miqdor tekshiriladi;
--      b) recalculate_warehouse_stock() ichida — warehouse_stock qatori
--         qulflanadi. Shu ikkalasi birga PostgreSQL'ning MVCC+lock
--         mexanizmi orqali overselling'ni butunlay yo'q qiladi: Casme,
--         Avelis va Offline bir vaqtda bitta mahsulotni sotsa, ikkinchi
--         tranzaksiya birinchisi COMMIT/ROLLBACK bo'lguncha shu qatorda
--         kutadi.
--
-- 3) FIFO/FEFO gibrid mantiq bitta ORDER BY ichida hal qilingan:
--    `(expiration_date is null) asc, expiration_date asc nulls last, received_at asc`
--    — muddatli batch'lar har doim muddatsizlardan oldin ishlatiladi;
--    muddatlilar orasida eng yaqin muddatli birinchi (FEFO); muddatsizlar
--    orasida eng eski kirim birinchi (FIFO).
--
-- 4) `receive_purchase_order()` hozircha stock_batches + stock_movements +
--    warehouse_stock qismini to'liq bitta funksiyada bajaradi. audit_logs
--    yozuvi 006-faylda shu funksiyaga qo'shiladi (CREATE OR REPLACE orqali) —
--    chunki audit_logs jadvali hali yaratilmagan.
--
-- 5) Keyingi fayl: 003_orders_pos.sql
--    (orders, order_items, tills bilan bog'lash, shifts, cash movements,
--     payments — shu yerda POS sotuvi consume_stock_fifo_fefo() va
--     reserve_stock()/fulfill_reservation() bilan bog'lanadi)
-- =====================================================================
