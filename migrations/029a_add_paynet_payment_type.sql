-- =====================================================================
-- 029a_add_paynet_payment_type.sql
--
-- MUHIM: bu faylni ALOHIDA ishga tushiring, 029b'dan OLDIN va ALOHIDA
-- "Run" bosing. PostgreSQL'da yangi enum qiymatini bir xil
-- tranzaksiyada QO'SHIB HAM, ISHLATIB HAM bo'lmaydi (xuddi
-- 007a_add_operator_role.sql'dagi kabi).
-- =====================================================================

alter type payment_type add value if not exists 'paynet';
