-- Rollback: 039_fix_open_shift_zero_cash.sql
-- Eslatma: bu — eski (xatoli) xatti-harakatga qaytarish, tavsiya etilmaydi.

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

  insert into shift_cash_movements (shift_id, type, amount, created_by)
  values (v_shift_id, 'boshlangich', p_opening_cash, p_cashier_id);

  return v_shift_id;
end;
$function$;
