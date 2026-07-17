-- =====================================================================
-- 027_fix_consume_stock_fifo_aggregate.sql
--
-- KRITIK BUG FIX: `consume_stock_fifo_fefo()` — bu funksiya HAR BIR
-- sotuvda (POS va onlayn buyurtmalarda) chaqiriladi. Ichida:
--
--   select coalesce(sum(remaining_quantity), 0) ... for update;
--
-- PostgreSQL "FOR UPDATE is not allowed with aggregate functions"
-- xatosini tashlaydi — SUM() va FOR UPDATE bitta so'rovda birga
-- ishlatilishi mumkin emas. Bu xato hozirgacha yashiringan edi, chunki
-- POS/Order yaratish funksiyasi birinchi marta haqiqiy UI orqali
-- (Kassa sahifasi) sinaldi.
--
-- TUZATISH: ikkita alohida so'rov (avval SUM tekshiruvi, keyin FOR
-- UPDATE loop) — BITTA loop'ga birlashtirildi. Qoldiqni tekshirish
-- ENDI loop ichida (qatorlar allaqachon qulflangan holda) hisoblanadi,
-- va agar yetarli bo'lmasa — loop TUGAGANDAN KEYIN xato tashlanadi.
-- PostgreSQL'da RAISE EXCEPTION shu funksiya ichida bajarilgan barcha
-- INSERT/UPDATE'larni (shu jumladan loop davomidagilarni) AVTOMATIK
-- ROLLBACK qiladi — shuning uchun bu xavfsiz: "yetarli qoldiq yo'q"
-- holatida hech qanday qisman o'zgarish saqlanib qolmaydi.
--
-- Boshqa hech narsa o'zgarmadi — FIFO/FEFO tartibi, xato xabarlari,
-- funksiya imzosi bir xil qoladi.
-- =====================================================================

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
  v_available_total      numeric(12,2) := 0;
  v_total_cost            numeric(12,2) := 0;
  batch record;
  v_take numeric(12,2);
begin
  perform require_role(
    p_created_by,
    array['admin', 'menejer', 'omborchi', 'kassir', 'operator']::user_role[]
  );

  if p_quantity <= 0 then
    raise exception 'Chiqim miqdori musbat bo''lishi kerak';
  end if;

  -- ✅ TUZATILDI: avvalgi ALOHIDA "SELECT SUM(...) FOR UPDATE" so'rovi
  -- olib tashlandi. Endi BITTA loop — qatorlarni FOR UPDATE bilan
  -- qulflaydi, jami mavjud miqdorni HISOBLAYDI va shu bilan birga
  -- FIFO/FEFO tartibida iste'mol qiladi.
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
    v_available_total := v_available_total + batch.remaining_quantity;

    if v_remaining_to_consume > 0 then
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
    end if;
  end loop;

  -- ✅ Tekshiruv loop'dan KEYIN — agar yetarli bo'lmasa, shu funksiya
  -- ichidagi barcha UPDATE/INSERT'lar avtomatik bekor qilinadi
  -- (PostgreSQL exception-rollback semantikasi).
  if v_available_total < p_quantity then
    raise exception
      'Omborda yetarli qoldiq yo''q (product: %, ombor: %). Mavjud: %, kerak: %',
      p_product_id, p_warehouse_id, v_available_total, p_quantity
      using errcode = 'P0001';
  end if;

  perform recalculate_warehouse_stock(p_product_id, p_warehouse_id);

  return v_total_cost;
end;
$$;
