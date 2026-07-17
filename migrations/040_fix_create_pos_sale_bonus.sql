-- =====================================================================
-- 040_fix_create_pos_sale_bonus.sql
--
-- MUHIM XATO TUZATISH: `create_pos_sale()` — bu POS'dan haqiqatda
-- chaqiriladigan "o'ram" (wrapper) funksiya, u ichida `create_order_core()`
-- ni chaqiradi. 037-migratsiyada bonus ishlatish funksiyasini
-- QO'SHGANDA, faqat ICHKI `create_order_core()` yangilangan edi —
-- lekin tashqi `create_pos_sale()` o'ram funksiyasi yangilanmagan edi.
--
-- NATIJA: PostgREST aniq parametr signaturasini talab qilgani uchun,
-- frontend `p_bonus_redeem_amount` bilan chaqirganda, funksiya
-- TOPILMAGAN xatosi bergan — BU FAQAT BONUS SOTUVLARIGA EMAS, BALKI
-- BARCHA POS SOTUVLARIGA TA'SIR QILGAN (chunki frontend har doim shu
-- maydonni yuboradi, hatto 0 bo'lsa ham).
--
-- YECHIM: `create_pos_sale()` ga ham xuddi shu parametr qo'shildi va
-- ichki chaqiruvga uzatildi.
-- =====================================================================

drop function if exists create_pos_sale(
  uuid, uuid, uuid, jsonb, jsonb, uuid, numeric, numeric, uuid, text, text, numeric
);

CREATE OR REPLACE FUNCTION public.create_pos_sale(p_till_id uuid, p_shift_id uuid, p_cashier_id uuid, p_items jsonb, p_payments jsonb, p_customer_id uuid DEFAULT NULL::uuid, p_discount_percent numeric DEFAULT 0, p_discount_amount numeric DEFAULT 0, p_client_generated_id uuid DEFAULT NULL::uuid, p_promo_code text DEFAULT NULL::text, p_gift_card_code text DEFAULT NULL::text, p_gift_card_amount numeric DEFAULT NULL::numeric, p_bonus_redeem_amount numeric DEFAULT 0)
 RETURNS TABLE(out_order_id uuid, out_order_number text, out_total_amount numeric, out_debt_amount numeric, out_payment_status payment_status, out_bonus_used numeric)
 LANGUAGE sql
AS $function$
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
    p_immediate_fulfillment => true,
    p_promo_code            => p_promo_code,
    p_gift_card_code        => p_gift_card_code,
    p_gift_card_amount      => p_gift_card_amount,
    p_bonus_redeem_amount   => p_bonus_redeem_amount
  );
$function$

;
