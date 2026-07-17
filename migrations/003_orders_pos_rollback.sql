-- =====================================================================
-- 003_orders_pos_rollback.sql
-- 003_orders_pos.sql'ni BEKOR QILISH
-- Tartib: trigger -> funksiya (shu jumladan consume_stock_fifo_fefo'ni
--         002-versiyaga QAYTARISH) -> jadval -> tip
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TRIGGERNI O'CHIRISH
-- ---------------------------------------------------------------------
drop trigger if exists trg_generate_order_number on orders;
drop trigger if exists trg_orders_updated_at on orders;
drop trigger if exists trg_deliveries_updated_at on deliveries;  -- ehtiyot uchun (005 mavjud bo'lsa)

-- ---------------------------------------------------------------------
-- 2. 003-DA QO'SHILGAN FUNKSIYALARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop function if exists close_shift(uuid, numeric, uuid);
drop function if exists open_shift(uuid, uuid, numeric);
drop function if exists process_refund(uuid, numeric, payment_type, text, uuid);
drop function if exists cancel_order(uuid, uuid);
drop function if exists update_order_fulfillment(uuid, fulfillment_status, uuid);
drop function if exists create_online_order(order_channel, text, jsonb, uuid, jsonb, numeric, numeric, text, text, jsonb);
drop function if exists create_pos_sale(uuid, uuid, uuid, jsonb, jsonb, uuid, numeric, numeric, uuid);
drop function if exists create_order_core(
  order_channel, jsonb, jsonb, uuid, numeric, numeric, uuid, uuid, uuid,
  uuid, text, jsonb, boolean, text, text
);
drop function if exists apply_order_completion_effects(uuid);
drop function if exists generate_order_number();

-- ---------------------------------------------------------------------
-- 2.1 consume_stock_fifo_fefo() NI 002-DAGI ASL HOLATIGA QAYTARISH
--     (numeric qaytarish o'rniga — void)
-- ---------------------------------------------------------------------
drop function if exists consume_stock_fifo_fefo(uuid, uuid, numeric, movement_reason, uuid, uuid);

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
    select id, remaining_quantity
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

    v_remaining_to_consume := v_remaining_to_consume - v_take;
  end loop;

  perform recalculate_warehouse_stock(p_product_id, p_warehouse_id);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. SEQUENCE'LARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop sequence if exists casme_order_seq;
drop sequence if exists avelis_order_seq;
drop sequence if exists offline_order_seq;

-- ---------------------------------------------------------------------
-- 4. JADVALLARNI O'CHIRISH (FK-xavfsiz tartibda, CASCADE bilan)
-- ---------------------------------------------------------------------
drop table if exists customer_bonus_history cascade;
drop table if exists external_order_map cascade;
drop table if exists refunds cascade;
drop table if exists payments cascade;
drop table if exists order_fulfillment_history cascade;
drop table if exists order_status_history cascade;
drop table if exists order_items cascade;
drop table if exists orders cascade;
drop table if exists debts cascade;
drop table if exists shift_cash_movements cascade;
drop table if exists shifts cascade;
drop table if exists audit_logs cascade;

-- ---------------------------------------------------------------------
-- 5. TIPLARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop type if exists order_status;
drop type if exists payment_status;
drop type if exists fulfillment_status;
drop type if exists payment_type;
drop type if exists shift_status;
drop type if exists cash_movement_type;
drop type if exists bonus_type;
drop type if exists debt_party;
drop type if exists debt_direction;

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- - consume_stock_fifo_fefo() 002-darajasiga (void qaytaruvchi versiya)
--   MUVAFFAQIYATLI qaytarildi.
-- - DIQQAT: bu fayl orders/order_items/payments/debts/audit_logs kabi
--   BARCHA tranzaksion tarixni butunlay o'chiradi (CASCADE). Bu eng
--   OG'IR rollback — productionda bajarishdan oldin TO'LIQ BACKUP shart.
-- - Agar 004/005/006/007 hali rollback qilinmagan bo'lsa, bu fayl ular
--   bilan bog'liq FK xatoliklariga olib kelishi mumkin — shuning uchun
--   rollbacklar FAQAT 007->001 tartibida, ketma-ket bajarilishi kerak.
-- =====================================================================
