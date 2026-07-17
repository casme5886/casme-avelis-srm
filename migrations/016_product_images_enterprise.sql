-- =====================================================================
-- 016_product_images_enterprise.sql
-- Product Images — Enterprise darajaga ko'tarish
-- =====================================================================

-- =====================================================================
-- 1. YANGI USTUNLAR: variantlar, alt text, blur, hash, o'lcham, format
-- =====================================================================
alter table product_images add column if not exists alt_text text;
alter table product_images add column if not exists blur_data_url text;          -- LQIP (base64 tiny image)
alter table product_images add column if not exists content_hash text;          -- duplicate tekshiruvi uchun
alter table product_images add column if not exists original_format text;
alter table product_images add column if not exists file_size_bytes int;
alter table product_images add column if not exists width int;
alter table product_images add column if not exists height int;

-- Variant path'lari (WebP, 3 o'lcham) — original storage_path bilan bir qatorda
alter table product_images add column if not exists path_thumb_small text;   -- 150x150
alter table product_images add column if not exists path_thumb_medium text;  -- 500x500
alter table product_images add column if not exists path_thumb_large text;   -- 1200x1200

-- Bir mahsulot ichida bir xil rasm ikki marta yuklanmasin
create unique index if not exists idx_product_images_dedup
  on product_images(product_id, content_hash)
  where deleted_at is null and content_hash is not null;

comment on column product_images.content_hash is
  'SHA-256 (yoki shunga o''xshash) hash — bir xil faylni qayta yuklashni aniqlash uchun (client tomonda hisoblanadi).';
comment on column product_images.blur_data_url is
  'Kichik (masalan 20x20) base64 rasm — Next.js Image blur placeholder (LQIP) uchun.';

-- =====================================================================
-- 2. STORAGE CLEANUP QUEUE
--    Muammo: mahsulot yoki rasm soft-delete qilinganda Storage'dagi
--    HAQIQIY fayl o'chmaydi (DB — soft delete, Storage — fayl tizimi,
--    ikkalasi mustaqil). Yechim: soft-delete "asl fayl"ni EMAS, balki
--    METADATA'ni yashiradi; HAQIQIY fayl faqat quyidagi ikki holatda
--    o'chadi:
--      a) rasm ALMASHTIRILGANDA (eski fayl endi hech kimga kerak emas)
--      b) mahsulot HARD-DELETE qilinganda (bizda yo'q — RLS bloklaydi)
--    Shuning uchun "orfan fayllar"ni yig'ish uchun NAVBAT jadvali
--    kerak — Server Action buni to'g'ridan-to'g'ri Storage'dan
--    o'chirmoqchi bo'lsa ham, muvaffaqiyatsiz bo'lishi mumkin (tarmoq,
--    huquq) — shu holatlar uchun "keyinroq tozalash" ro'yxati.
-- =====================================================================
create table storage_cleanup_queue (
  id uuid primary key default gen_random_uuid(),
  storage_paths text[] not null,          -- bitta rasmning barcha variantlari (original+3 thumb)
  reason text not null,                   -- 'image_deleted' | 'image_replaced' | 'product_archived'
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  attempted_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_cleanup_queue_pending on storage_cleanup_queue(status) where status = 'pending';

comment on table storage_cleanup_queue is
  'Storage''dan o''chirilishi kerak bo''lgan orfan fayllar navbati. Cron/Edge Function orqali davriy ravishda qayta ishlanadi (pending -> done/failed).';

-- Rasm soft-delete qilinganda avtomatik navbatga qo'shish
create or replace function queue_image_for_cleanup()
returns trigger
language plpgsql
as $$
declare
  v_paths text[];
begin
  if new.deleted_at is not null and old.deleted_at is null then
    v_paths := array_remove(array[
      old.storage_path, old.path_thumb_small, old.path_thumb_medium, old.path_thumb_large
    ], null);

    insert into storage_cleanup_queue (storage_paths, reason)
    values (v_paths, 'image_deleted');
  end if;

  return new;
end;
$$;

create trigger trg_queue_image_cleanup
  after update of deleted_at on product_images
  for each row execute function queue_image_for_cleanup();

comment on function queue_image_for_cleanup() is
  'Rasm soft-delete qilinganda uning barcha fayl variantlarini storage_cleanup_queue''ga qo''shadi — haqiqiy Storage fayli keyinroq (Edge Function/cron) tomonidan o''chiriladi.';

alter table storage_cleanup_queue enable row level security;
create policy "cleanup_queue_select" on storage_cleanup_queue
  for select using (get_my_role() in ('admin', 'menejer'));

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA QILINDI:
--   - alt_text, blur_data_url, content_hash, o'lcham/format metama'lumot
--   - 3 ta thumbnail variant uchun ustunlar (path_thumb_*)
--   - Duplicate himoyasi — unique(product_id, content_hash)
--   - storage_cleanup_queue — "orfan fayl" muammosini tutib oladigan,
--     amaliy yechim (Storage o'chirish tarmoq chaqiruvi bo'lgani uchun
--     DB tranzaksiyasi ichida 100% kafolatlab bo'lmaydi — shuning uchun
--     navbat + keyinroq qayta urinish patterni ishlatildi).
--
-- ESLATMA: bu SQL fayl faqat METADATA saqlash tuzilmasini beradi.
-- Haqiqiy WebP konvertatsiya/thumbnail generatsiya/EXIF tozalash —
-- BARCHASI CLIENT (brauzer, canvas) tomonda amalga oshiriladi, chunki
-- serverda rasm qayta ishlash uchun alohida worker/Edge Function
-- infratuzilmasi yo'q.
-- =====================================================================
