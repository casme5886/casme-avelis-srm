-- =====================================================================
-- 013_product_images.sql
-- Mahsulot rasmlari — ko'p rasmli galereya, cover, cascade soft-delete
-- =====================================================================

-- =====================================================================
-- 1. product_images JADVALI
-- =====================================================================
create table product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  storage_path text not null,           -- 'products/{product_id}/{filename}' (company-assets bucket ichida)
  is_cover boolean not null default false,
  display_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references profiles(id)
);

create index idx_product_images_product on product_images(product_id) where deleted_at is null;
create index idx_product_images_order on product_images(product_id, display_order);

-- Bitta mahsulotda faqat BITTA faol cover bo'lishi mumkin
create unique index idx_one_cover_per_product on product_images(product_id)
  where is_cover = true and deleted_at is null;

comment on table product_images is
  'Mahsulot rasmlari (10 tagacha, trigger orqali cheklangan). Fayllar company-assets bucket ichida products/{product_id}/ prefiksida saqlanadi. Soft-delete only.';

-- =====================================================================
-- 2. MAKSIMAL 10 TA RASM CHEKLOVI
-- =====================================================================
create or replace function guard_max_product_images()
returns trigger
language plpgsql
as $$
declare
  v_count int;
begin
  select count(*) into v_count
    from product_images
    where product_id = new.product_id and deleted_at is null;

  if v_count >= 10 then
    raise exception 'Bitta mahsulot uchun maksimal 10 ta rasm ruxsat etilgan'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger trg_guard_max_product_images
  before insert on product_images
  for each row execute function guard_max_product_images();

-- =====================================================================
-- 3. COVER RASMNI O'RNATISH (atomik — bitta funksiya orqali)
-- =====================================================================
create or replace function set_cover_product_image(p_image_id uuid, p_changed_by uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product_id uuid;
begin
  select product_id into v_product_id
    from product_images
    where id = p_image_id and deleted_at is null
    for update;

  if v_product_id is null then
    raise exception 'Rasm topilmadi: %', p_image_id;
  end if;

  update product_images set is_cover = false
    where product_id = v_product_id and is_cover = true;

  update product_images set is_cover = true
    where id = p_image_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('product_images', p_image_id, 'set_cover',
    jsonb_build_object('product_id', v_product_id), p_changed_by);
end;
$$;

comment on function set_cover_product_image(uuid, uuid) is
  'Tanlangan rasmni cover qiladi, avvalgi cover''ni bekor qiladi — bitta tranzaksiyada (unique index buzilmasligi uchun).';

-- =====================================================================
-- 4. MAHSULOT ARXIVLANGANDA RASMLARNI HAM CASCADE SOFT-DELETE QILISH
-- =====================================================================
create or replace function cascade_soft_delete_product_images()
returns trigger
language plpgsql
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update product_images
      set deleted_at = now()
      where product_id = new.id and deleted_at is null;
  end if;

  return new;
end;
$$;

comment on function cascade_soft_delete_product_images() is
  'Mahsulot arxivlanganda (products.deleted_at o''rnatilganda) uning barcha rasmlari ham avtomatik soft-delete qilinadi.';

create trigger trg_cascade_soft_delete_product_images
  after update of deleted_at on products
  for each row execute function cascade_soft_delete_product_images();

-- =====================================================================
-- 5. RLS — product_images
-- =====================================================================
alter table product_images enable row level security;

create policy "product_images_select" on product_images
  for select using (auth.role() = 'authenticated');

create policy "product_images_write" on product_images
  for insert with check (get_my_role() in ('admin', 'menejer'));

create policy "product_images_update" on product_images
  for update using (get_my_role() in ('admin', 'menejer'));

-- DELETE policy YO'Q — faqat soft-delete (deleted_at UPDATE) orqali

-- =====================================================================
-- 6. STORAGE RLS — company-assets bucket ichida "products/" prefiksi
--    uchun ADMIN+MENEJER'ga yozish (012-patch faqat admin-only edi,
--    mahsulot rasmlari uchun menejer ham kerak — products_write bilan
--    bir xil rol to'plami).
-- =====================================================================
create policy "company_assets_menejer_insert_products" on storage.objects
  for insert with check (
    bucket_id = 'company-assets' and name like 'products/%'
    and get_my_role() in ('admin', 'menejer')
  );

create policy "company_assets_menejer_update_products" on storage.objects
  for update using (
    bucket_id = 'company-assets' and name like 'products/%'
    and get_my_role() in ('admin', 'menejer')
  );

create policy "company_assets_menejer_delete_products" on storage.objects
  for delete using (
    bucket_id = 'company-assets' and name like 'products/%'
    and get_my_role() in ('admin', 'menejer')
  );

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA QILINDI:
--   1) product_images — 10 tagacha rasm, trigger orqali cheklangan.
--   2) Cover rasm — unique partial index + atomik RPC orqali (race-safe).
--   3) Cascade soft-delete — mahsulot arxivlanganda rasmlar AVTOMATIK
--      (ilova kodi buni "unutib qo'yishi" mumkin emas — DB kafolatlaydi).
--   4) Storage RLS kengaytirildi — menejer ham "products/" prefiksiga
--      yoza oladi (products_write bilan bir xil rol to'plami, izchillik).
--
-- XAVFSIZLIK:
--   - product_images uchun ham DELETE policy yo'q — hard delete
--     boshidanoq bloklangan (products/customers'dagi kabi keyinchalik
--     patch qilish shart bo'lmadi, bu safar to'g'ridan-to'g'ri to'g'ri
--     loyihalandi).
--   - Storage RLS `name like 'products/%'` orqali — ilova path'ni doim
--     shu prefiks bilan yozishi SHART, aks holda RLS rad etadi (bu
--     ilovada tasodifiy boshqa joyga yozishning oldini oladi).
-- =====================================================================
