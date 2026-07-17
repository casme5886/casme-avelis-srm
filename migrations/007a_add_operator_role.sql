-- =====================================================================
-- 007a_add_operator_role.sql
--
-- MUHIM: Bu fayl 007_rls.sql'dan OLDIN, ALOHIDA tranzaksiya sifatida
-- ishga tushirilishi SHART.
--
-- Sabab: PostgreSQL'da `ALTER TYPE ... ADD VALUE` bilan qo'shilgan yangi
-- enum qiymatini O'SHA TRANZAKSIYA ichida ishlatib bo'lmaydi (masalan
-- CREATE POLICY ichida `role = 'operator'` deb yozish). Agar 007a va 007
-- bitta faylda/tranzaksiyada bo'lsa, migratsiya xato bilan to'xtaydi.
--
-- Supabase Migration CLI har bir faylni ODATDA alohida tranzaksiyada
-- ishga tushiradi — shuning uchun ikkita alohida fayl yetarli (qo'shimcha
-- COMMIT buyrug'i kerak emas).
-- =====================================================================

alter type user_role add value if not exists 'operator';

-- Operator uchun chegirma limiti — talab: "chegirma bera olmaydi"
insert into role_discount_limits (role, max_discount_percent)
values ('operator', 0)
on conflict (role) do update set max_discount_percent = 0;
