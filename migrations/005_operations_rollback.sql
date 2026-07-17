-- =====================================================================
-- 005_operations_rollback.sql
-- 005_operations.sql'ni BEKOR QILISH
-- Tartib: view -> funksiya (shu jumladan 002-versiyaga QAYTARISH) ->
--         jadval -> tip
--
-- MUHIM: receive_stock_batch() va receive_purchase_order() 005-da
-- CREATE OR REPLACE bilan o'zgartirilgan edi (yangi parametr / audit
-- log qo'shilgan). To'g'ri rollback — ularni shunchaki DROP qilish
-- EMAS, balki 002-dagi ASL holatiga QAYTARISH (chunki 002/003 hali
-- ularga bog'liq bo'lishi mumkin).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. VIEW'LARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop view if exists v_supplier_performance;
drop view if exists v_low_stock;

-- ---------------------------------------------------------------------
-- 2. 005-DA QO'SHILGAN FUNKSIYALARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop function if exists check_expiring_batches();
drop function if exists check_low_stock();
drop function if exists update_delivery_status(uuid, delivery_status, uuid);
drop function if exists close_inventory_count(uuid, uuid);
drop function if exists record_inventory_count_item(uuid, uuid, numeric, uuid);
drop function if exists open_inventory_count(uuid, uuid);
drop function if exists process_defect(uuid, uuid, numeric, text, uuid, text);
drop function if exists process_return(uuid, numeric, text, boolean, numeric, payment_type, uuid, text);
drop function if exists cancel_purchase_order(uuid, uuid);

-- ---------------------------------------------------------------------
-- 2.1 receive_stock_batch() NI 002-DAGI ASL HOLATIGA QAYTARISH
--     (p_movement_reason parametrisiz versiya)
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- 2.2 receive_purchase_order() NI 003-DAGI ASL HOLATIGA QAYTARISH
--     (audit_logs yozuvisiz versiya)
-- ---------------------------------------------------------------------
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
end;
$$;

-- ---------------------------------------------------------------------
-- 3. JADVALLARNI O'CHIRISH (FK-xavfsiz tartibda, CASCADE bilan)
-- ---------------------------------------------------------------------
drop table if exists inventory_count_items cascade;
drop table if exists inventory_counts cascade;
drop table if exists deliveries cascade;
drop table if exists notifications cascade;
drop table if exists defects cascade;
drop table if exists returns cascade;

-- ---------------------------------------------------------------------
-- 4. TIPLARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop type if exists inventory_count_status;
drop type if exists delivery_status;
drop type if exists notification_type;
drop type if exists notification_channel;

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- - receive_stock_batch() va receive_purchase_order() 002/003-darajasiga
--   MUVAFFAQIYATLI qaytarildi (DROP emas, CREATE OR REPLACE) — shuning
--   uchun 001-004 funksionalligi UZILMAYDI.
-- - returns/defects/inventory_counts/deliveries/notifications
--   jadvallaridagi barcha tarixiy ma'lumot QAYTARILMAS o'chiriladi —
--   productionda backup SHART.
-- - v_low_stock va v_supplier_performance view'lari o'chirilgani uchun
--   ularga bog'liq dashboard so'rovlari xato beradi — ilova darajasida
--   moslashtirish kerak.
-- =====================================================================
