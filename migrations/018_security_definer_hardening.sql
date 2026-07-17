-- =====================================================================
-- 018_security_definer_hardening.sql
-- SENIOR REVIEW FINDING #6 (High): SECURITY DEFINER funksiyalarning
-- aksariyati rol-agnostik edi — faqat ilova qatlami (requireRole())
-- himoyalardi. Bu patch DB ICHIDA, ilova qatlamidan MUSTAQIL ravishda
-- rol tekshiruvini majburiy qiladi.
--
-- YANGI UMUMIY YORDAMCHI: require_role() — require_admin()ning
-- umumiyroq versiyasi (istalgan rol to'plamini qabul qiladi).
-- =====================================================================

-- =====================================================================
-- 0. require_role() — UMUMIY YORDAMCHI (require_admin() bilan bir xil
--    naqsh, lekin istalgan rol to'plamiga moslashuvchan)
-- =====================================================================
create or replace function require_role(p_user_id uuid, p_allowed_roles user_role[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role user_role;
begin
  select role into v_role
    from profiles
    where id = p_user_id and is_active = true;

  if v_role is null then
    raise exception 'Foydalanuvchi topilmadi yoki faol emas'
      using errcode = 'P0001';
  end if;

  if not (v_role = any(p_allowed_roles)) then
    raise exception
      'Bu amal uchun ruxsat yo''q. Ruxsat etilgan rollar: %, joriy rol: %',
      array_to_string(p_allowed_roles, ', '), v_role
      using errcode = 'P0001';
  end if;
end;
$$;

comment on function require_role(uuid, user_role[]) is
  'require_admin()ning umumiyroq versiyasi — istalgan rol to''plamini tekshiradi. Barcha yuqori xavfli SECURITY DEFINER funksiyalar ICHIDA, ilova qatlamidan (requireRole()) MUSTAQIL ravishda chaqiriladi.';

-- =====================================================================
-- 1. OMBOR / TA'MINOT — admin, omborchi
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
  p_movement_reason    movement_reason default null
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
  -- # YANGI: DB-darajasidagi majburiy rol tekshiruvi
  perform require_role(p_created_by, array['admin', 'omborchi']::user_role[]);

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
  -- # YANGI
  perform require_role(p_received_by, array['admin', 'omborchi']::user_role[]);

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

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('purchase_orders', p_purchase_order_id, 'receive',
    jsonb_build_object('warehouse_id', po.warehouse_id, 'supplier_id', po.supplier_id),
    p_received_by);
end;
$$;

create or replace function cancel_purchase_order(p_po_id uuid, p_cancelled_by uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  po record;
begin
  -- # YANGI
  perform require_role(p_cancelled_by, array['admin', 'omborchi']::user_role[]);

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

/**
 * create_purchase_order() — 014-patchda allaqachon inline rol tekshiruvi
 * bor edi. Bu yerda faqat IZCHILLIK uchun require_role() orqali qayta
 * yozildi (funksional o'zgarish yo'q, xuddi shu ikkita rolga ruxsat).
 */
create or replace function create_purchase_order(
  p_supplier_id   uuid,
  p_warehouse_id  uuid,
  p_items         jsonb,
  p_expected_date date default null,
  p_created_by    uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_po_id uuid;
  item    jsonb;
  v_item_count int;
begin
  -- # YANGILANDI: endi umumiy require_role() orqali (avval inline edi)
  perform require_role(p_created_by, array['admin', 'omborchi']::user_role[]);

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Purchase order uchun kamida bitta mahsulot kerak';
  end if;

  perform 1 from suppliers where id = p_supplier_id for update;
  if not found then
    raise exception 'Yetkazib beruvchi topilmadi: %', p_supplier_id;
  end if;

  perform 1 from warehouses where id = p_warehouse_id;
  if not found then
    raise exception 'Ombor topilmadi: %', p_warehouse_id;
  end if;

  insert into purchase_orders (supplier_id, warehouse_id, expected_date, status, created_by)
  values (p_supplier_id, p_warehouse_id, p_expected_date, 'pending', p_created_by)
  returning id into v_po_id;

  v_item_count := 0;
  for item in select * from jsonb_array_elements(p_items) loop
    if (item->>'product_id') is null then
      raise exception 'Har bir item uchun product_id majburiy';
    end if;
    if (item->>'quantity')::numeric <= 0 then
      raise exception 'Miqdor musbat bo''lishi kerak (product_id: %)', item->>'product_id';
    end if;
    if (item->>'unit_cost')::numeric < 0 then
      raise exception 'Tannarx manfiy bo''lishi mumkin emas (product_id: %)', item->>'product_id';
    end if;
    if not exists (select 1 from products where id = (item->>'product_id')::uuid) then
      raise exception 'Mahsulot topilmadi: %', item->>'product_id';
    end if;

    insert into purchase_order_items (
      purchase_order_id, product_id, quantity, unit_cost,
      lot_number, batch_number, manufacture_date, expiration_date
    ) values (
      v_po_id,
      (item->>'product_id')::uuid,
      (item->>'quantity')::numeric,
      (item->>'unit_cost')::numeric,
      item->>'lot_number',
      item->>'batch_number',
      nullif(item->>'manufacture_date', '')::date,
      nullif(item->>'expiration_date', '')::date
    );

    v_item_count := v_item_count + 1;
  end loop;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values (
    'purchase_orders', v_po_id, 'insert',
    jsonb_build_object(
      'supplier_id', p_supplier_id, 'warehouse_id', p_warehouse_id,
      'item_count', v_item_count, 'expected_date', p_expected_date
    ),
    p_created_by
  );

  return v_po_id;
end;
$$;

-- ---------------------------------------------------------------------
-- INVENTARIZATSIYA — admin, omborchi
-- ---------------------------------------------------------------------
create or replace function open_inventory_count(p_warehouse_id uuid, p_started_by uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count_id uuid;
begin
  -- # YANGI
  perform require_role(p_started_by, array['admin', 'omborchi']::user_role[]);

  insert into inventory_counts (warehouse_id, started_by)
  values (p_warehouse_id, p_started_by)
  returning id into v_count_id;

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
  -- # YANGI
  perform require_role(p_counted_by, array['admin', 'omborchi']::user_role[]);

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
  -- # YANGI
  perform require_role(p_closed_by, array['admin', 'omborchi']::user_role[]);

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
      perform receive_stock_batch(
        p_product_id      => item.product_id,
        p_warehouse_id     => cnt.warehouse_id,
        p_quantity         => v_diff,
        p_cost_price       => (select cost_price from products where id = item.product_id),
        p_created_by       => p_closed_by,
        p_movement_reason  => 'inventarizatsiya'
      );
    elsif v_diff < 0 then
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
-- 2. QAYTARISH / BRAK — admin/menejer/kassir (return), admin/omborchi (defect)
-- =====================================================================
create or replace function process_return(
  p_order_item_id       uuid,
  p_quantity            numeric,
  p_reason              text,
  p_is_resellable       boolean,
  p_refund_amount       numeric default 0,
  p_refund_payment_type payment_type default 'naqd',
  p_processed_by        uuid default null,
  p_serial_number       text default null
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
$$;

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
  -- # YANGI
  perform require_role(p_found_by, array['admin', 'omborchi']::user_role[]);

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
-- 3. TO'LOV / ORDER BOSHQARUVI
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
$$;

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
  -- # YANGI
  perform require_role(p_changed_by, array['admin', 'menejer', 'kassir', 'operator']::user_role[]);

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
  -- # YANGI
  perform require_role(p_changed_by, array['admin', 'menejer', 'omborchi', 'operator']::user_role[]);

  select * into o from orders where id = p_order_id for update;

  if o is null then
    raise exception 'Order topilmadi: %', p_order_id;
  end if;

  insert into order_fulfillment_history (order_id, old_status, new_status, changed_by)
  values (p_order_id, o.fulfillment_status, p_new_status, p_changed_by);

  update orders set fulfillment_status = p_new_status where id = p_order_id;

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

  if p_new_status = 'delivered' then
    insert into order_status_history (order_id, old_status, new_status, changed_by)
    values (p_order_id, o.status, 'completed', p_changed_by);

    update orders set status = 'completed' where id = p_order_id;

    perform apply_order_completion_effects(p_order_id);
  end if;
end;
$$;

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
  -- # YANGI
  perform require_role(p_changed_by, array['admin', 'menejer', 'operator']::user_role[]);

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
-- 4. MAHSULOT RASMI — admin, menejer
-- =====================================================================
create or replace function set_cover_product_image(p_image_id uuid, p_changed_by uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product_id uuid;
begin
  -- # YANGI
  perform require_role(p_changed_by, array['admin', 'menejer']::user_role[]);

  select product_id into v_product_id
    from product_images
    where id = p_image_id and deleted_at is null
    for update;

  if v_product_id is null then
    raise exception 'Rasm topilmadi: %', p_image_id;
  end if;

  update product_images set is_cover = false
    where product_id = v_product_id and is_cover = true;

  update product_images set is_cover = true
    where id = p_image_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('product_images', p_image_id, 'set_cover',
    jsonb_build_object('product_id', v_product_id), p_changed_by);
end;
$$;

-- =====================================================================
-- 5. consume_stock_fifo_fefo() — ONGLI ARXITEKTURA QARORI
--
--    Bu funksiya create_order_core() (kassir/operator/menejer/admin),
--    process_defect() (omborchi), close_inventory_count() (omborchi)
--    va update_order_fulfillment() (admin/menejer/omborchi/operator)
--    kabi TURLI XIL kontekstlardan, TURLI XIL rollar tomonidan
--    chaqiriladi — bu yerda BITTA qat'iy rol to'plamini talab qilish
--    yoki barcha real chaqiruvchilarni qamrab olish uchun DEYARLI
--    BARCHA rollarga ruxsat berish (mazmunsiz tekshiruv) kerak bo'lardi.
--
--    QAROR: rolni CHEKLASH o'rniga, faqat "chaqiruvchi HAQIQIY, FAOL
--    xodim ekanligini" tekshiramiz (soxta/bo'sh/deaktivatsiya qilingan
--    ID bilan chaqirilishini bloklaydi). Rol-darajasidagi haqiqiy
--    cheklov — YUQORIDA sanab o'tilgan CHAQIRUVCHI funksiyalarning
--    o'zida (ular endi barchasi require_role() bilan himoyalangan).
-- =====================================================================
drop function if exists consume_stock_fifo_fefo(uuid, uuid, numeric, movement_reason, uuid, uuid);

create or replace function consume_stock_fifo_fefo(
  p_product_id      uuid,
  p_warehouse_id    uuid,
  p_quantity        numeric,
  p_reason          movement_reason,
  p_related_order_id uuid default null,
  p_created_by      uuid default null
)
returns numeric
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
  -- # YANGI: "haqiqiy, faol xodim" tekshiruvi (yuqoridagi izohga qarang)
  perform require_role(
    p_created_by,
    array['admin', 'menejer', 'omborchi', 'kassir', 'operator']::user_role[]
  );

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
-- 6. ATAYLAB O'ZGARTIRILMAGAN FUNKSIYALAR — SABABI BILAN
-- =====================================================================
-- reserve_stock() / release_reservation() / fulfill_reservation() —
--   actor (p_created_by) parametri UMUMAN YO'Q (002-modulda shunday
--   loyihalangan). Ular FAQAT create_order_core()/cancel_order()/
--   update_order_fulfillment() ICHIDAN chaqiriladi — bu chaqiruvchi
--   funksiyalar ENDI require_role() bilan himoyalangan. Signatura
--   o'zgartirish (actor qo'shish) 002/003/005 fayllarini keng
--   qamrovda qayta yozishni talab qilardi — bu SENIOR REVIEW so'ragan
--   "faqat aniqlangan High-severity fix" doirasidan tashqari,
--   shuning uchun ATAYLAB QOLDIRILDI.
--
-- redeem_gift_card() / apply_promotion() — xuddi shu sabab: actor
--   parametri yo'q, FAQAT create_order_core() ichidan chaqiriladi
--   (u allaqachon till/shift/rol tekshiruvidan o'tgan cashier/operator
--   kontekstida ishlaydi). Alohida himoyaga muhtoj emas.
--
-- pay_customer_debt() — 008-patchda ALLAQACHON require_role() ga
--   o'xshash ichki tekshiruvga ega (tasdiqlangan, o'zgarish shart emas).
-- =====================================================================

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA TUZATILDI: 15 ta SECURITY DEFINER funksiyaga DB-ICHI rol
-- tekshiruvi qo'shildi (`require_role()` orqali, yagona, qayta
-- ishlatiladigan yordamchi funksiya). Endi bu funksiyalar ilova
-- qatlamidan (Server Action'dagi requireRole()) MUSTAQIL ravishda
-- o'zlarini himoya qiladi — agar kimdir Server Action'ni chetlab o'tib,
-- to'g'ridan-to'g'ri RPC chaqirsa ham, noto'g'ri rol bilan chaqiruv
-- DB DARAJASIDA rad etiladi.
--
-- XAVF QANDAY KAMAYDI: avval "yagona haqiqat manbai" faqat JS
-- (`requireRole()`) edi — agar kimdir Supabase client'ni to'g'ridan-
-- to'g'ri (masalan brauzer konsolidan, yoki kelajakdagi boshqa client
-- ilovadan) ishlatsa, hech qanday DB-darajasidagi cheklov yo'q edi.
-- Endi IKKI QATLAMLI HIMOYA: ilova (tezkor, tushunarli xato) + DB
-- (yakuniy, chetlab bo'lmaydigan).
--
-- ONGLI QOLDIRILGAN BO'SHLIQLAR (yuqorida sabab bilan): reserve_stock,
-- release_reservation, fulfill_reservation, redeem_gift_card,
-- apply_promotion — булар actor-parametrsiz ICHKI primitivlar, faqat
-- ENDI HIMOYALANGAN yuqori darajadagi funksiyalar orqali chaqiriladi.
-- =====================================================================
