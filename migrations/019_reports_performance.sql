-- =====================================================================
-- 019_reports_performance.sql
-- SENIOR REVIEW FINDING #9 (High): getProfitReportAction va
-- getEmployeePerformanceAction cheklovsiz qator tortib, JS'da
-- agregatsiya qilardi. Bu ikkita DB funksiyasi orqali SQL-darajasidagi
-- agregatsiyaga o'tkaziladi — natija har doim KICHIK (guruhlangan)
-- bo'ladi, JS'da katta massiv bilan ishlash shart emas.
--
-- SECURITY INVOKER (ataylab, DEFINER emas): bu funksiyalar faqat
-- O'QIYDI va chaqiruvchining o'z RLS huquqidan foydalanishi kerak —
-- kassir/operator bu funksiyalarni chaqirsa (garchi ilova ularga bu
-- imkonni bermasa ham), faqat RLS ruxsat bergan qatorlarni ko'rishi
-- kerak. `language sql` funksiyalar PostgreSQL'da DEFAULT holda
-- INVOKER huquqlari bilan ishlaydi (SECURITY DEFINER ATAYLAB
-- yozilmagan).
-- =====================================================================

-- =====================================================================
-- 1. PROFIT REPORT — kanal bo'yicha SQL-darajasida agregatsiya
--    Natija har doim ≤ order_channel enum qiymatlari soni (hozircha 3)
--    qator — pagination shart emas, chunki natija tabiatan kichik.
-- =====================================================================
create or replace function get_profit_report_summary(
  p_from_date date,
  p_to_date   date
)
returns table (
  channel     order_channel,
  revenue     numeric,
  cost        numeric,
  profit      numeric,
  order_count bigint
)
language sql
stable
as $$
  select
    o.channel,
    coalesce(sum(oi.subtotal), 0)                          as revenue,
    coalesce(sum(oi.quantity * oi.cost_price), 0)           as cost,
    coalesce(sum(oi.subtotal - oi.quantity * oi.cost_price), 0) as profit,
    count(distinct o.id)                                    as order_count
  from orders o
  join order_items oi on oi.order_id = o.id
  where o.status = 'completed'
    and o.created_at >= p_from_date
    and o.created_at < (p_to_date + 1)
  group by o.channel;
$$;

comment on function get_profit_report_summary(date, date) is
  'Foyda hisobotini kanal bo''yicha SQL-darajasida (GROUP BY) agregatlaydi. SECURITY INVOKER — chaqiruvchining RLS huquqiga bo''ysunadi. Natija har doim kichik (≤3 qator), pagination shart emas.';

-- =====================================================================
-- 2. EMPLOYEE PERFORMANCE — sahifalash bilan, DB-darajasida agregatsiya
-- =====================================================================
create or replace function get_employee_performance_report(
  p_from_date date,
  p_to_date   date,
  p_limit     int default 50,
  p_offset    int default 0
)
returns table (
  employee_id  uuid,
  full_name    text,
  order_count  bigint,
  total_sales  numeric
)
language sql
stable
as $$
  select
    o.cashier_id                    as employee_id,
    p.full_name,
    count(*)                        as order_count,
    coalesce(sum(o.total_amount), 0) as total_sales
  from orders o
  join profiles p on p.id = o.cashier_id
  where o.status = 'completed'
    and o.cashier_id is not null
    and o.created_at >= p_from_date
    and o.created_at < (p_to_date + 1)
  group by o.cashier_id, p.full_name
  order by total_sales desc
  limit p_limit offset p_offset;
$$;

comment on function get_employee_performance_report(date, date, int, int) is
  'Xodimlar samaradorligini SQL-darajasida (GROUP BY + LIMIT/OFFSET) hisoblaydi. Hech qachon butun orders jadvalini JS''ga tortmaydi.';

-- Sahifalash uchun umumiy xodimlar sonini bilish (pagination UI'da "jami N ta")
create or replace function get_employee_performance_count(
  p_from_date date,
  p_to_date   date
)
returns bigint
language sql
stable
as $$
  select count(distinct o.cashier_id)
  from orders o
  where o.status = 'completed'
    and o.cashier_id is not null
    and o.created_at >= p_from_date
    and o.created_at < (p_to_date + 1);
$$;

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA TUZATILDI: ikkita hisobot endi butun order/order_items
-- to'plamini Node'ga tortib, JS'da `reduce`/`forEach` bilan
-- agregatsiya qilmaydi — SQL `GROUP BY` buni bevosita, indekslangan
-- `created_at` ustuni orqali samarali bajaradi.
--
-- XAVF QANDAY KAMAYDI: avval 10,000+ buyurtmali oyda bu ikkala
-- action Node process xotirasiga ~10,000 qator + JS massiv operatsiyasi
-- yuklardi (sekinlashuv, katta Server Action javob hajmi). Endi
-- serverga FAQAT tayyor, kichik (guruhlangan) natija qaytadi.
--
-- MAJBURIY SANA ORALIG'I: allaqachon Zod `dateRangeSchema`da
-- `fromDate`/`toDate` **required** (optional emas) edi — bu talab
-- avvaldan bajarilgan, endi DB funksiyalari ham parametrni majburiy
-- qabul qiladi (default qiymat yo'q).
-- =====================================================================
