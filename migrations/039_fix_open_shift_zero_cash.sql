-- =====================================================================
-- 039_fix_open_shift_zero_cash.sql
--
-- XATO TUZATISH: `open_shift()` funksiyasi 0 (nol) boshlang'ich pul
-- bilan smena ochishga uringanda "shift_cash_movements_amount_check"
-- (amount > 0) cheklovini buzib, xato berardi.
--
-- SABAB: funksiya HAR DOIM shift_cash_movements'ga yozuv qo'shishga
-- urinardi, hatto summa 0 bo'lsa ham.
--
-- YECHIM: harakat yozuvi FAQAT summa 0 dan katta bo'lganda yaratiladi.
-- 0 pul bilan smena ochish — to'g'ri, oddiy holat (masalan kassada
-- hali naqd pul yo'q) — bunda shifts.opening_cash baribir 0 sifatida
-- to'g'ri saqlanadi, faqat keraksiz "0 harakat" yozuvi yaratilmaydi.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.open_shift(p_till_id uuid, p_cashier_id uuid, p_opening_cash numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_shift_id uuid;
begin
  if exists (select 1 from shifts where till_id = p_till_id and status = 'open') then
    raise exception 'Bu kassada allaqachon ochiq smena mavjud: %', p_till_id;
  end if;

  insert into shifts (till_id, cashier_id, opening_cash, status)
  values (p_till_id, p_cashier_id, p_opening_cash, 'open')
  returning id into v_shift_id;

  -- ✅ TUZATILDI: harakat yozuvi FAQAT summa 0 dan katta bo'lganda
  -- yaratiladi — chunki shift_cash_movements_amount_check cheklovi
  -- "amount > 0" talab qiladi. 0 pul bilan smena ochish TO'LIQ
  -- to'g'ri holat (masalan kassada hali naqd pul yo'q) — bunday holda
  -- shunchaki HARAKAT YOZUVI yaratilmaydi, lekin shifts.opening_cash
  -- baribir 0 sifatida to'g'ri saqlanadi.
  if p_opening_cash > 0 then
    insert into shift_cash_movements (shift_id, type, amount, created_by)
    values (v_shift_id, 'boshlangich', p_opening_cash, p_cashier_id);
  end if;

  return v_shift_id;
end;
$function$

;
