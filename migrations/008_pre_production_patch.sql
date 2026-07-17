-- =====================================================================
-- 008_pre_production_patch.sql
-- Productionga chiqishdan oldingi MAJBURIY patchlar
-- (checklist band #1, #2, #3)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. company_settings — BOSHLANG'ICH SEED QATOR
--    Bu jadval SINGLETON (id boolean, faqat bitta qator bo'lishi mumkin).
--    Seed qilinmasa, ilova birinchi marta sozlamalarni o'qishga
--    uringanda "qator topilmadi" xatosiga uchraydi.
--    company_name/logo/telegram/sms kabi maydonlar ATAYLAB NULL —
--    bularni admin keyinroq Settings sahifasi orqali to'ldiradi.
-- ---------------------------------------------------------------------
insert into company_settings (id, tax_percent, default_currency)
values (true, 0, 'UZS')
on conflict (id) do nothing;

comment on table company_settings is
  'Singleton sozlamalar jadvali. Bitta qator (id=true) 008-patch orqali oldindan yaratilgan. company_name/logo/telegram_bot_token/sms_provider_config kabi maydonlarni admin Settings sahifasi orqali to''ldiradi.';

-- ---------------------------------------------------------------------
-- 2. payments.paid_at UCHUN INDEX
--    v_cash_flow_daily va kunlik hisobotlar shu ustun bo'yicha
--    guruhlaydi — index performance auditda tavsiya etilgan edi.
-- ---------------------------------------------------------------------
create index if not exists idx_payments_paid_at on payments(paid_at);

-- =====================================================================
-- 3. customers.total_debt — HUJJATLASHTIRISH + MOSLIK TEKSHIRUV VIEW'I
--
--    MUHIM TOPILMA: customers.total_debt hozircha FAQAT ORTADI —
--    create_order_core() qarzga sotuv bo'lganda uni oshiradi
--    (`update customers set total_debt = total_debt + v_debt`), LEKIN
--    mijoz qarzni to'lab qaytarganda uni KAMAYTIRUVCHI funksiya HALI
--    YOZILMAGAN (loyihada "qarz to'lash" alohida so'ralmagan edi).
--
--    Bu — kelgusi bosqichda (Next.js/API qatlamida yoki alohida SQL
--    patchda) `pay_customer_debt()` funksiyasi zarurligini bildiradi.
--    Hozircha bu holatni OSHKORA hujjatlashtiramiz va real vaqtda
--    solishtirish uchun view qo'shamiz.
-- =====================================================================
comment on column customers.total_debt is
  'Kesh/agregat ustun: create_order_core() qarzga sotuv paytida OSHIRADI. HOZIRDA buni KAMAYTIRUVCHI "qarz to''lash" funksiyasi mavjud EMAS — bu ustun faqat bir yo''nalishda ishonchli. Haqiqiy holatni tekshirish uchun v_customer_debt_check view''idan foydalaning.';

create or replace view v_customer_debt_check as
select
  c.id as customer_id,
  c.full_name,
  c.total_debt as cached_total_debt,
  coalesce(
    (select sum(d.amount - d.paid_amount)
     from debts d
     where d.customer_id = c.id and d.party_type = 'customer' and d.status = 'open'),
    0
  ) as computed_open_debt,
  c.total_debt - coalesce(
    (select sum(d.amount - d.paid_amount)
     from debts d
     where d.customer_id = c.id and d.party_type = 'customer' and d.status = 'open'),
    0
  ) as discrepancy
from customers c
where c.deleted_at is null;

comment on view v_customer_debt_check is
  'customers.total_debt (kesh) bilan debts jadvalidan hisoblangan haqiqiy ochiq qarz o''rtasidagi farqni ko''rsatadi. discrepancy != 0 bo''lgan qatorlar — muvofiqlik buzilgan mijozlar (masalan qarz to''lash funksiyasi yozilmaganidan keyin qo''lda to''lov qilingan hollarda). Ilova darajasida davriy monitoring uchun ishlatilsin.';

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- 1) company_settings — seed qator idempotent (`on conflict do nothing`),
--    migratsiya bir necha marta ishga tushirilsa ham xavfsiz.
-- 2) idx_payments_paid_at — `if not exists` bilan, xavfsiz qayta ishga
--    tushiriladi.
-- 3) v_customer_debt_check — FAQAT o'qish uchun (hech narsani
--    o'zgartirmaydi), shuning uchun ishlab chiqarishga zararsiz qo'shiladi.
--    Kelgusi ishda (Next.js/API bosqichida yoki alohida migratsiyada)
--    `pay_customer_debt(p_customer_id, p_amount, p_processed_by)`
--    funksiyasi yozilishi TAVSIYA ETILADI — bu hozircha ANIQLANGAN, lekin
--    ATAYLAB ushbu patch doirasidan tashqarida qoldirilgan (talab
--    qilinmagan doirani kengaytirmaslik uchun).
-- =====================================================================
