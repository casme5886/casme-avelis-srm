/**
 * Ilova o'zi qo'llaydigan baza o'zgarishlari (har deploydan keyin, server
 * ishga tushganda avtomatik). Har biri faqat BIR MARTA bajariladi —
 * `public._app_migrations` jadvalida belgilanadi.
 *
 * QOIDA: mavjud yozuvni hech qachon o'zgartirmang — yangi o'zgarish uchun
 * ro'yxat oxiriga yangi id bilan qo'shing.
 */
export const APP_MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: '2026-11-28-01-store-plan-limit',
    sql: `
      -- Tarif: nechta do'kon ochish mumkin (har do'kon uchun to'lov olinadi)
      alter table company_settings add column if not exists plan_name text not null default 'Start';
      alter table company_settings add column if not exists max_stores integer not null default 1;

      -- Har mijozga bitta do'kon: ortiqcha "Avelis do'koni" filiali va kassasi o'chirib qo'yiladi
      -- (tarix saqlanishi uchun o'chirib tashlanmaydi, faqat nofaol qilinadi)
      update tills set is_active = false
        where branch_id in (select id from branches where name ilike 'Avelis%');
      update branches set is_active = false where name ilike 'Avelis%';
    `,
  },
  {
    id: '2026-11-28-02-module-web-orders',
    sql: `
      alter table company_settings add column if not exists module_web_orders boolean not null default false;
      -- Hozirgi (Casme & Avelis) kompaniyada sayt buyurtmalari ishlatiladi
      update company_settings set module_web_orders = true;
    `,
  },
  {
    id: '2026-11-28-03-web-orders-off',
    sql: `update company_settings set module_web_orders = false;`,
  },
  {
    id: '2026-11-28-04-branch-online-orders',
    sql: `alter table branches add column if not exists online_orders boolean not null default false;`,
  },
  {
    id: '2026-11-29-01-pos-seller-note-customer-extra',
    sql: `
      alter table customers add column if not exists birth_date date;
      alter table customers add column if not exists extra_phones text[] not null default '{}';
      alter table orders add column if not exists seller_id uuid references profiles(id);
    `,
  },
  {
    id: '2026-11-29-02-product-free-price',
    sql: `alter table products add column if not exists free_price boolean not null default false;`,
  },
];
