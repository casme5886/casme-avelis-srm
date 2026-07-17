-- =====================================================================
-- 038_employee_payroll_history.sql
--
-- Xodimlarning OYLIK KPI bonusi va maoshi HISOBLANGAN VAQTDA
-- "suratga olinadi" (snapshot) va doimiy saqlanadi — shunda:
--   1) Har bir xodim profilida "Qachon qancha maosh/KPI oldi" tarixi
--      ko'rinadi
--   2) Keyinchalik xodimning KPI foizi yoki maoshi o'zgarsa ham,
--      ESKI hisob-kitoblar o'zgarmay qoladi (haqiqiy moliyaviy
--      yozuv sifatida)
-- =====================================================================

create table employee_payroll_history (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references profiles(id),
  period_start date not null,
  period_end date not null,
  calculated_at timestamptz not null default now(),
  calculated_by uuid references profiles(id),
  total_sales numeric(12,2) not null default 0,
  order_count int not null default 0,
  commission_percent numeric(5,2) not null default 0,
  kpi_bonus numeric(12,2) not null default 0,
  monthly_salary numeric(12,2) not null default 0,
  total_pay numeric(12,2) not null default 0
);

create index idx_payroll_history_employee on employee_payroll_history(employee_id, calculated_at desc);

alter table employee_payroll_history enable row level security;

create policy payroll_history_select on employee_payroll_history
  for select using (get_my_role() = any (array['admin'::user_role, 'menejer'::user_role]));

create policy payroll_history_insert on employee_payroll_history
  for insert with check (get_my_role() = 'admin'::user_role);

comment on table employee_payroll_history is 'Har bir oylik KPI/maosh hisob-kitobining doimiy yozuvi (snapshot).';
