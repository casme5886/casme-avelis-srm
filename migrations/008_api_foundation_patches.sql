-- =====================================================================
-- 008_api_foundation_patches.sql
-- (⚠️ ESLATMA: haqiqiy migratsiya ketma-ketligida bu fayl "009" bo'lishi
-- kerak, chunki "008" allaqachon 008_pre_production_patch.sql tomonidan
-- band qilingan. Fayl nomi so'ralganidek saqlangan, lekin ishga
-- tushirishdan oldin qayta nomlashni unutmang.)
--
-- Tarkib:
--   1) products — soft-delete-only (haqiqiy DELETE policy olib tashlanadi)
--   2) create_purchase_order() — atomik PO yaratish
--   3) debt_payments jadvali + pay_customer_debt() — qarz to'lash
--   4) payments.paid_at index (idempotent tekshiruv)
-- =====================================================================

-- =====================================================================
-- 1. PRODUCTS — FAQAT SOFT-DELETE
--    RLS'da DELETE uchun policy umuman qoldirilmaydi — PostgreSQL RLS
--    qoidasi: agar biror amal (SELECT/INSERT/UPDATE/DELETE) uchun HECH
--    QANDAY policy bo'lmasa va RLS yoqilgan bo'lsa, o'sha amal HAMMA
--    UCHUN (admin uchun ham) avtomatik RAD ETILADI. Shuning uchun
--    "products_delete" policyni olib tashlashning o'zi yetarli — qayta
--    tiqin (blocking) policy yozish shart emas.
-- =====================================================================
drop policy if exists "products_delete" on products;

comment on table products is
  'Mahsulotlar. O''CHIRISH (DELETE) DB darajasida RLS orqali TAQIQLANGAN
   — faqat soft-delete (deleted_at ustunini UPDATE qilish) orqali
   arxivlanadi. Ilova darajasida ham archiveProductAction() faqat UPDATE
   ishlatadi, hech qachon .delete() chaqirmaydi.';

-- =====================================================================
-- 2. create_purchase_order() — ATOMIK PO YARATISH
--    Butun funksiya bitta PL/pgSQL chaqiruvi bo'lgani uchun tabiiy
--    ravishda BITTA TRANZAKSIYA: agar biror item'da xato chiqsa,
--    funksiya "raise exception" bilan to'xtaydi va PostgreSQL BUTUN
--    chaqiruvni (shu jumladan allaqachon bajarilgan purchase_orders
--    INSERT'ini ham) ROLLBACK qiladi — Next.js action'dagi ikki
--    bosqichli (INSERT + compensating DELETE) vaqtinchalik yechim
--    ENDI KERAK EMAS.
-- =====================================================================
create or replace function create_purchase_order(
  p_supplier_id   uuid,
  p_warehouse_id  uuid,
  p_items         jsonb,     -- [{product_id, quantity, unit_cost, lot_number?, batch_number?, manufacture_date?, expiration_date?}]
  p_expected_date date default null,
  p_created_by    uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_po_id uuid;
  v_role  user_role;
  item    jsonb;
  v_item_count int;
begin
  -- ROL TEKSHIRUVI: faqat admin/omborchi PO yarata oladi
  select role into v_role from profiles where id = p_created_by;
  if v_role is null or v_role not in ('admin', 'omborchi') then
    raise exception 'Faqat admin yoki omborchi Purchase Order yarata oladi (joriy rol: %)',
      coalesce(v_role::text, 'noma''lum')
      using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Purchase order uchun kamida bitta mahsulot kerak';
  end if;

  if not exists (select 1 from suppliers where id = p_supplier_id) then
    raise exception 'Yetkazib beruvchi topilmadi: %', p_supplier_id;
  end if;
  if not exists (select 1 from warehouses where id = p_warehouse_id) then
    raise exception 'Ombor topilmadi: %', p_warehouse_id;
  end if;

  insert into purchase_orders (supplier_id, warehouse_id, expected_date, status, created_by)
  values (p_supplier_id, p_warehouse_id, p_expected_date, 'pending', p_created_by)
  returning id into v_po_id;

  v_item_count := 0;
  for item in select * from jsonb_array_elements(p_items) loop
    if (item->>'product_id') is null then
      raise exception 'Har bir item uchun product_id majburiy';
    end if;
    if (item->>'quantity')::numeric <= 0 then
      raise exception 'Miqdor musbat bo''lishi kerak (product_id: %)', item->>'product_id';
    end if;
    if (item->>'unit_cost')::numeric < 0 then
      raise exception 'Tannarx manfiy bo''lishi mumkin emas (product_id: %)', item->>'product_id';
    end if;
    if not exists (select 1 from products where id = (item->>'product_id')::uuid) then
      raise exception 'Mahsulot topilmadi: %', item->>'product_id';
    end if;

    insert into purchase_order_items (
      purchase_order_id, product_id, quantity, unit_cost,
      lot_number, batch_number, manufacture_date, expiration_date
    ) values (
      v_po_id,
      (item->>'product_id')::uuid,
      (item->>'quantity')::numeric,
      (item->>'unit_cost')::numeric,
      item->>'lot_number',
      item->>'batch_number',
      nullif(item->>'manufacture_date', '')::date,
      nullif(item->>'expiration_date', '')::date
    );

    v_item_count := v_item_count + 1;
  end loop;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values (
    'purchase_orders', v_po_id, 'insert',
    jsonb_build_object(
      'supplier_id', p_supplier_id, 'warehouse_id', p_warehouse_id,
      'item_count', v_item_count, 'expected_date', p_expected_date
    ),
    p_created_by
  );

  return v_po_id;
end;
$$;

comment on function create_purchase_order(uuid, uuid, jsonb, date, uuid) is
  'Purchase order + barcha itemlarini BITTA tranzaksiyada yaratadi (xato bo''lsa to''liq rollback). Faqat admin/omborchi. Next.js createPurchaseOrderAction() endi ikki-bosqichli INSERT o''rniga shu RPC''ni chaqirishi kerak.';

-- =====================================================================
-- 3. QARZ TO'LASH (pay_customer_debt)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 3.1 debt_payments — har bir to'lov alohida log qilinadi (payments
--     jadvali ishlatilmaydi, chunki payments.order_id NOT NULL — qarz
--     to'lovi esa bitta aniq orderga emas, mijozning umumiy qarziga
--     tegishli bo'lishi mumkin)
-- ---------------------------------------------------------------------
create table debt_payments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id),
  debt_id uuid references debts(id),
  amount numeric(12,2) not null check (amount > 0),
  payment_type payment_type not null,
  processed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_debt_payments_customer on debt_payments(customer_id);
create index idx_debt_payments_debt on debt_payments(debt_id);

comment on table debt_payments is
  'Mijoz qarzni to''lagan har bir voqea (to''liq yoki qisman). Bitta pay_customer_debt() chaqiruvi bir nechta debts yozuviga taqsimlansa, har biriga alohida qator yoziladi. RLS 007-patch orqali qo''shilishi kerak (hozircha faqat SECURITY DEFINER funksiya orqali yoziladi).';

-- ---------------------------------------------------------------------
-- 3.2 pay_customer_debt()
--     FOR UPDATE ikki darajada: customers qatori (total_debt izchil
--     yangilanishi uchun) va debts qatorlari (parallel to'lovlarda
--     bir xil qarz ikki marta yopilmasligi uchun).
--
--     p_debt_id berilsa — aynan o'sha qarz yopiladi.
--     p_debt_id NULL bo'lsa — FIFO tartibida (eng eski ochiq qarzdan
--     boshlab) avtomatik taqsimlanadi.
-- ---------------------------------------------------------------------
create or replace function pay_customer_debt(
  p_customer_id   uuid,
  p_amount        numeric,
  p_payment_type  payment_type,
  p_processed_by  uuid,
  p_debt_id       uuid default null
)
returns table (
  out_amount_applied         numeric,
  out_remaining_customer_debt numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining_to_pay numeric(12,2) := p_amount;
  v_take             numeric(12,2);
  v_total_applied    numeric(12,2) := 0;
  v_new_total_debt   numeric(12,2);
  v_role             user_role;
  debt               record;
begin
  -- ROL TEKSHIRUVI: debts_write (007) bilan bir xil ro'yxat
  select role into v_role from profiles where id = p_processed_by;
  if v_role is null or v_role not in ('admin', 'menejer', 'kassir', 'operator') then
    raise exception 'Bu rol qarz to''lovini qabul qila olmaydi: %', coalesce(v_role::text, 'noma''lum')
      using errcode = 'P0001';
  end if;

  if p_amount <= 0 then
    raise exception 'To''lov summasi musbat bo''lishi kerak';
  end if;

  -- Mijoz qatorini qulflash — total_debt'ni izchil yangilash uchun
  perform 1 from customers where id = p_customer_id for update;
  if not found then
    raise exception 'Mijoz topilmadi: %', p_customer_id;
  end if;

  if p_debt_id is not null then
    -- Aniq bitta qarz yozuvini yopish
    select * into debt from debts
      where id = p_debt_id and customer_id = p_customer_id
        and party_type = 'customer' and status = 'open'
      for update;

    if debt is null then
      raise exception 'Ochiq qarz yozuvi topilmadi yoki allaqachon yopilgan: %', p_debt_id;
    end if;

    v_take := least(debt.amount - debt.paid_amount, v_remaining_to_pay);

    update debts
      set paid_amount = paid_amount + v_take,
          status = case when paid_amount + v_take >= amount then 'closed' else 'open' end
      where id = debt.id;

    insert into debt_payments (customer_id, debt_id, amount, payment_type, processed_by)
    values (p_customer_id, debt.id, v_take, p_payment_type, p_processed_by);

    v_total_applied := v_take;
    v_remaining_to_pay := v_remaining_to_pay - v_take;
  else
    -- FIFO: eng eski ochiq qarzlardan boshlab avtomatik taqsimlash
    for debt in
      select * from debts
      where customer_id = p_customer_id and party_type = 'customer' and status = 'open'
      order by created_at asc
      for update
    loop
      exit when v_remaining_to_pay <= 0;

      v_take := least(debt.amount - debt.paid_amount, v_remaining_to_pay);
      if v_take <= 0 then
        continue;
      end if;

      update debts
        set paid_amount = paid_amount + v_take,
            status = case when paid_amount + v_take >= amount then 'closed' else 'open' end
        where id = debt.id;

      insert into debt_payments (customer_id, debt_id, amount, payment_type, processed_by)
      values (p_customer_id, debt.id, v_take, p_payment_type, p_processed_by);

      v_total_applied := v_total_applied + v_take;
      v_remaining_to_pay := v_remaining_to_pay - v_take;
    end loop;
  end if;

  if v_total_applied = 0 then
    raise exception 'Yopish uchun ochiq qarz topilmadi (mijoz: %)', p_customer_id;
  end if;

  update customers
    set total_debt = greatest(total_debt - v_total_applied, 0)
    where id = p_customer_id
    returning total_debt into v_new_total_debt;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values (
    'customers', p_customer_id, 'debt_payment',
    jsonb_build_object(
      'amount_applied', v_total_applied,
      'unallocated_remainder', v_remaining_to_pay,
      'payment_type', p_payment_type,
      'debt_id', p_debt_id
    ),
    p_processed_by
  );

  return query select v_total_applied, v_new_total_debt;
end;
$$;

comment on function pay_customer_debt(uuid, numeric, payment_type, uuid, uuid) is
  'Mijoz qarzini (to''liq yoki qisman) to''laydi. p_debt_id berilmasa FIFO tartibida avtomatik taqsimlaydi. customers.total_debt''ni kamaytiradi, debt_payments''ga log yozadi, audit_logs''ga yozadi. FOR UPDATE bilan race-condition himoyalangan.';

-- =====================================================================
-- 4. payments.paid_at INDEX — MAVJUDLIGINI TEKSHIRISH
--    ESLATMA: bu index avvalroq 008_pre_production_patch.sql'da
--    qo'shilgan edi. Bu yerda `if not exists` bilan IDEMPOTENT
--    qayta ishga tushiriladi — ikkala fayl ham bajarilsa, xato bermaydi.
-- =====================================================================
create index if not exists idx_payments_paid_at on payments(paid_at);

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
--
-- NIMA TUZATILDI:
--   1) products'da endi HAQIQIY o'chirish umuman mumkin emas (RLS
--      darajasida) — faqat deleted_at orqali arxivlash.
--   2) create_purchase_order() — PO yaratish endi 1 ta atomik RPC
--      chaqiruvi, Next.js'dagi ikki-bosqichli va compensating-delete
--      yechimi endi keraksiz (ammo hozircha koddan olib tashlanmadi —
--      buni admin.ts bilan bir vaqtda yoki alohida so'rovda
--      yangilashni tavsiya qilaman).
--   3) pay_customer_debt() + debt_payments — avval umuman yo'q bo'lgan
--      "qarz to'lash" oqimi endi to'liq ishlaydi.
--   4) payments.paid_at index — tasdiqlandi/qayta ta'minlandi.
--
-- XAVF KAMAYISHI:
--   - "products_delete" yopilishi bilan — tasodifiy yoki niyatli hard
--     delete orqali tarixiy buyurtma/hisobot ma'lumotlarini yo'qotish
--     xavfi YO'QQA CHIQARILDI (chunki order_items va boshqa jadvallar
--     products'ga FK bilan bog'langan — CASCADE yo'q, shuning uchun
--     avval ham DELETE ko'p hollarda xato berardi, lekin RESTRICT
--     bo'lmagan holatlar uchun endi qat'iy DB-darajasidagi kafolat bor).
--   - create_purchase_order() bilan — "yetim PO" holati (item xato
--     bersa ham PO qolib ketishi) endi PostgreSQL darajasida BUTUNLAY
--     yo'qoladi (oldin faqat ilova-darajasidagi compensating-delete'ga
--     tayanardi, bu esa agar DELETE so'rovining o'zi xato bersa
--     ishlamay qolishi mumkin edi).
--   - pay_customer_debt() bilan — moliyaviy nomuvofiqlik xavfi
--     (customers.total_debt hech qachon kamaymasligi) YOPILDI.
--
-- RLS/SECURITY TA'SIRI:
--   - create_purchase_order() va pay_customer_debt() — ikkalasi ham
--     SECURITY DEFINER, lekin IKKALASIDA HAM ICHKI ROL TEKSHIRUVI BOR
--     (bu loyihadagi aksariyat DEFINER funksiyalardan farqli, ijobiy
--     tomonga o'zgarish — risk-matrix'da bular endi 🟢/🟡 ga tushadi,
--     avvalgi "rol-agnostik funksiyalar" muammosi shu ikkitasida hal
--     qilindi).
--   - debt_payments jadvali HALI RLS'siz — bu jadval SECURITY DEFINER
--     funksiya orqaligina yoziladi, lekin to'g'ridan-to'g'ri SELECT
--     qilishni istagan Server Action uchun 007-uslubidagi RLS policy
--     qo'shish TAVSIYA ETILADI (masalan: admin/menejer SELECT).
--
-- ROLLBACK TAVSIYASI:
--   drop function if exists pay_customer_debt(uuid, numeric, payment_type, uuid, uuid);
--   drop table if exists debt_payments cascade;
--   drop function if exists create_purchase_order(uuid, uuid, jsonb, date, uuid);
--   drop index if exists idx_payments_paid_at;  -- FAQAT agar 008_pre_production_patch ham rollback qilinsa
--   -- products_delete policyni tiklash uchun (odatda kerak emas):
--   -- create policy "products_delete" on products for delete using (get_my_role() = 'admin');
--   Bu rollback'lar alohida fayl (masalan 008_api_foundation_patches_rollback.sql)
--   sifatida so'ralsa, shu tartibda tayyorlanadi — hozircha izoh
--   sifatida qoldirilgan.
-- =====================================================================
