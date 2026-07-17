-- =====================================================================
-- 029b_register_paynet_payment_method.sql
--
-- FAQAT 029a_add_paynet_payment_type.sql muvaffaqiyatli ishga
-- tushirilgandan KEYIN, ALOHIDA "Run" bilan bajaring.
-- =====================================================================

insert into payment_methods (code, display_name, sort_order)
values ('paynet', 'Paynet', 5)
on conflict (code) do nothing;
