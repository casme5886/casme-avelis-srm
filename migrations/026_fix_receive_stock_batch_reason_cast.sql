-- =====================================================================
-- 026_fix_receive_stock_batch_reason_cast.sql
--
-- BUG FIX: `receive_stock_batch()` funksiyasidagi COALESCE ichidagi
-- CASE ifodasi — 'yetkazib_beruvchidan'/'boshqa' satr literallari
-- `movement_reason` enum turiga aniq cast qilinmagan edi. PostgreSQL
-- COALESCE(movement_reason, text) turlarini birlashtira olmaydi va
-- "COALESCE types movement_reason and text cannot be matched" xatosini
-- tashlaydi.
--
-- Bu xato hozirgacha yashiringan edi, chunki `receive_stock_batch()`
-- birinchi marta HAQIQIY UI orqali (Kirim qilish sahifasi) chaqirildi —
-- avval faqat backend darajasida yozilgan, lekin frontend orqali hech
-- qachon sinalmagan edi.
--
-- TUZATISH: faqat ikkita satr literaliga aniq `::movement_reason` cast
-- qo'shildi — boshqa hech narsa o'zgarmadi (xatti-harakat bir xil,
-- faqat endi ishlaydi).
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

  -- ✅ TUZATILDI: ikkala satr literaliga ham ::movement_reason cast qo'shildi
  v_reason := coalesce(
    p_movement_reason,
    case when p_purchase_order_id is not null
      then 'yetkazib_beruvchidan'::movement_reason
      else 'boshqa'::movement_reason
    end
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
