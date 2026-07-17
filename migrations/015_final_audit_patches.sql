-- =====================================================================
-- 015_final_audit_patches.sql
-- Yakuniy production audit davomida topilgan 2 ta MUHIM tuzatish
-- =====================================================================

-- =====================================================================
-- 1. 🔴 MUHIM TOPILMA: VIEW'LAR RLS'NI BYPASS QILAYOTGAN EDI
--
--    SABAB: PostgreSQL'da view (agar `security_invoker=true`
--    belgilanmagan bo'lsa) VIEW EGASI (odatda jadval egasi bilan bir
--    xil — Supabase'da `postgres`/`supabase_admin`) nomidan ishlaydi.
--    Jadval egasi esa O'Z JADVALIGA RLS'ni AVTOMATIK BYPASS QILADI
--    (agar "FORCE ROW LEVEL SECURITY" qo'yilmagan bo'lsa — biz
--    qo'ymagan edik). Natijada: bu view'lar orqali so'ralganda,
--    pastdagi jadvallardagi (orders, payments, expenses va h.k.)
--    rol-asoslangan RLS filtrlari UMUMAN ISHLAMAYDI.
--
--    AMALIY TA'SIR: hozircha bu view'larga kirish FAQAT Server
--    Action'lar orqali (requireRole(['admin','menejer']) bilan
--    himoyalangan) sodir bo'lgani uchun ilova darajasida ekspluatatsiya
--    xavfi CHEKLANGAN edi. Lekin agar kimdir Supabase client orqali
--    TO'G'RIDAN-TO'G'RI shu view'larni so'rasa (Server Action'ni
--    chetlab o'tib), RLS cheklovlarisiz barcha ma'lumotni ko'rishi
--    MUMKIN EDI. Bu — DB darajasidagi haqiqiy zaiflik, ilova darajasidagi
--    to'g'ri xulq unga bog'liq bo'lib qolmasligi kerak.
--
--    YECHIM: `security_invoker = true` — bu view'lar endi SO'ROVCHI
--    FOYDALANUVCHI nomidan ishlaydi, ya'ni pastdagi jadvallarning RLS
--    policy'lari TO'G'RI qo'llaniladi.
-- =====================================================================

create or replace view v_order_profit
  with (security_invoker = true)
as
select
  o.id as order_id,
  o.order_number,
  o.channel,
  o.created_at,
  sum(oi.subtotal) as revenue,
  sum(oi.quantity * oi.cost_price) as cost,
  sum(oi.subtotal - oi.quantity * oi.cost_price) as profit,
  case when sum(oi.subtotal) > 0
    then round(sum(oi.subtotal - oi.quantity * oi.cost_price) / sum(oi.subtotal) * 100, 2)
    else 0
  end as margin_percent
from orders o
join order_items oi on oi.order_id = o.id
where o.status = 'completed'
group by o.id, o.order_number, o.channel, o.created_at;

create or replace view v_cash_flow_daily
  with (security_invoker = true)
as
with sales_cash_in as (
  select date_trunc('day', p.paid_at) as day, sum(p.amount) as amount
  from payments p
  where p.payment_type = 'naqd'
  group by 1
),
shift_in as (
  select date_trunc('day', created_at) as day, sum(amount) as amount
  from shift_cash_movements
  where type in ('cash_in', 'boshlangich')
  group by 1
),
shift_out as (
  select date_trunc('day', created_at) as day, sum(amount) as amount
  from shift_cash_movements
  where type in ('cash_out', 'inkassatsiya', 'xarajat')
  group by 1
),
expense_out as (
  select date_trunc('day', expense_date::timestamptz) as day, sum(amount) as amount
  from expenses
  group by 1
)
select
  coalesce(sc.day, si.day, so.day, eo.day) as day,
  coalesce(sc.amount, 0) as sales_cash_in,
  coalesce(si.amount, 0) as shift_cash_in,
  coalesce(so.amount, 0) as shift_cash_out,
  coalesce(eo.amount, 0) as expenses_out,
  coalesce(sc.amount, 0) + coalesce(si.amount, 0) - coalesce(so.amount, 0) - coalesce(eo.amount, 0) as net_cash_flow
from sales_cash_in sc
full outer join shift_in si on si.day = sc.day
full outer join shift_out so on so.day = coalesce(sc.day, si.day)
full outer join expense_out eo on eo.day = coalesce(sc.day, si.day, so.day);

create or replace view v_low_stock
  with (security_invoker = true)
as
select ws.product_id, ws.warehouse_id, p.sku, p.name_i18n, ws.total_quantity, ws.min_quantity
from warehouse_stock ws
join products p on p.id = ws.product_id
where ws.total_quantity <= ws.min_quantity and p.deleted_at is null;

create or replace view v_supplier_performance
  with (security_invoker = true)
as
select
  s.id as supplier_id,
  s.name,
  count(po.id) filter (where po.status = 'received') as total_received_orders,
  count(po.id) filter (
    where po.status = 'received' and po.expected_date is not null and po.received_at::date <= po.expected_date
  ) as on_time_orders,
  round(
    100.0 * count(po.id) filter (
      where po.status = 'received' and po.expected_date is not null and po.received_at::date <= po.expected_date
    ) / nullif(count(po.id) filter (where po.status = 'received' and po.expected_date is not null), 0),
    2
  ) as on_time_percent,
  round(
    avg(extract(epoch from (po.received_at - po.created_at)) / 86400.0) filter (where po.status = 'received'),
    1
  ) as avg_lead_time_days
from suppliers s
left join purchase_orders po on po.supplier_id = s.id
group by s.id, s.name;

create or replace view v_customer_debt_check
  with (security_invoker = true)
as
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

-- =====================================================================
-- 2. 🟡 TOPILMA: debt_payments JADVALIDA RLS UMUMAN YO'Q EDI
--    (008_api_foundation_patches.sql'da jadval yaratilganda "hozircha
--    RLS'siz" deb ATAYLAB qoldirilgan va aniq eslatilgan edi — endi
--    yopilmoqda).
-- =====================================================================
alter table debt_payments enable row level security;

create policy "debt_payments_select" on debt_payments
  for select using (get_my_role() in ('admin', 'menejer'));

-- INSERT uchun policy YO'Q — chunki bu jadvalga FAQAT
-- pay_customer_debt() SECURITY DEFINER funksiyasi orqali yoziladi
-- (to'g'ridan-to'g'ri INSERT ilova tomonidan hech qachon qilinmaydi).

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA TUZATILDI:
--   1) 5 ta view (`v_order_profit`, `v_cash_flow_daily`, `v_low_stock`,
--      `v_supplier_performance`, `v_customer_debt_check`) endi
--      `security_invoker = true` bilan — RLS ENDI HAQIQATDA ishlaydi,
--      ilova-darajasidagi requireRole() ga "ishonib qolish" shart emas.
--   2) `debt_payments` uchun RLS yoqildi (admin/menejer SELECT).
--
-- XAVF QANDAY KAMAYDI:
--   - Avval: agar kimdir Server Action'larni chetlab, to'g'ridan-to'g'ri
--     Supabase REST/client orqali shu 5 ta view'ga so'rov yuborsa —
--     ORDERS/PAYMENTS/EXPENSES kabi sezgir ma'lumotlarni RLS'siz,
--     TO'LIQ ko'rishi mumkin edi (masalan kassir boshqa kanal
--     buyurtmalarini yoki umumiy cash flow'ni ko'rishi mumkin edi).
--   - Endi: RLS DB darajasida haqiqatan ham qo'llaniladi — ilova
--     qatlami endi IKKINCHI himoya chizig'i, YAGONA emas.
--
-- QOLGAN TOPILMALAR (SQL patch talab qilmaydi, faqat operatsion eslatma):
--   - `001_production_schema.sql` — bu ENG BIRINCHI (keyinchalik butunlay
--     qayta qurilgan) qoralama fayl, HAQIQIY migratsiya ketma-ketligiga
--     KIRMAYDI. Uni repo/deploy jarayonidan OLIB TASHLASH kerak — aks
--     holda ikkita bir xil nomli view (`v_profit_by_channel`,
--     `v_low_stock`) e'lon qilingan fayllar orasida chalkashlik
--     tug'dirishi mumkin.
-- =====================================================================
