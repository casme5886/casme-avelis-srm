-- =====================================================================
-- 010_operations_commerce_patches.sql
--   1) deliveries.order_id — UNIQUE constraint
--   2) notifications — per-user read status (user_notification_reads)
-- =====================================================================

-- =====================================================================
-- 1. DELIVERIES — BITTA ORDERGA BITTA DELIVERY
--    assignCourierAction'dagi "tekshir-keyin-yoz" (check-then-write)
--    naqshi TOCTOU race-condition'ga ochiq edi: ikki operator bir
--    vaqtda "delivery mavjudmi" so'rasa, ikkalasi ham "yo'q" javobini
--    olib, ikkalasi ham INSERT qilishga urinishi mumkin edi.
--
--    Bu UNIQUE constraint bilan — ikkinchi INSERT DB darajasida
--    xato beradi (23505), ilova esa buni endi UPSERT orqali "birinchi
--    yaratadi, ikkinchisi yangilaydi"ga aylantiradi (atomik).
-- =====================================================================
alter table deliveries
  add constraint uq_deliveries_order unique (order_id);

comment on constraint uq_deliveries_order on deliveries is
  'Bitta orderga faqat bitta delivery yozuvi bo''lishi mumkin. assignCourierAction() endi shu constraint''ga tayanib UPSERT (onConflict: order_id) ishlatishi kerak — oldingi "tekshir-keyin-yoz" ikki bosqichli mantiq endi shart emas.';

-- =====================================================================
-- 2. NOTIFICATIONS — GLOBAL vs PER-USER READ STATUS BAHOSI
--
--    XULOSA: PER-USER YAXSHIROQ, shuning uchun qo'shilmoqda.
--
--    SABAB: notifications turlari (low_stock, expiring_batch, new_order,
--    shift_closed, daily_report) barchasi BIR NECHTA foydalanuvchiga
--    tegishli bo'lishi mumkin (masalan 3 ta omborchi bo'lsa, barchasi
--    "kam qoldiq" xabarini ko'rishi kerak). Global `is_read` bilan —
--    birinchi omborchi xabarni ochib ko'rgan zahoti, qolgan 2 tasi uni
--    "o'qilgan" deb ko'radi va E'TIBORSIZ QOLDIRISHI MUMKIN — bu
--    operatsion xavf (masalan kam qoldiq muddatida to'ldirilmay qolishi).
--
--    Shuning uchun productionda PER-USER holat TO'G'RIROQ yechim.
--    `notifications.is_read` USTUNI OLIB TASHLANMAYDI (backward-compat
--    va tezkor "hammasi uchun yopish" admin funksiyasi uchun foydali
--    qolishi mumkin), lekin ASOSIY manba endi quyidagi jadval bo'ladi.
-- =====================================================================
create table user_notification_reads (
  user_id uuid not null references profiles(id),
  notification_id uuid not null references notifications(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, notification_id)
);

create index idx_notification_reads_user on user_notification_reads(user_id);

alter table user_notification_reads enable row level security;

create policy "notif_reads_select_own" on user_notification_reads
  for select using (user_id = auth.uid());

create policy "notif_reads_insert_own" on user_notification_reads
  for insert with check (user_id = auth.uid());

comment on table user_notification_reads is
  'Har bir foydalanuvchi uchun ALOHIDA "o''qilgan" holati. notifications.is_read (global) bilan farqi: bu yerda bitta xabar bir nechta foydalanuvchi uchun mustaqil o''qilgan/o''qilmagan bo''lishi mumkin.';

-- ---------------------------------------------------------------------
-- 2.1 Qulaylik uchun view — joriy foydalanuvchi nuqtai nazaridan
--     xabarlar ro'yxati (har biriga shu foydalanuvchi o'qiganmi
--     degan bayroq bilan).
--
--     `security_invoker = true` — MUHIM: bu bo'lmasa, view PostgreSQL
--     15+ da view egasi (odatda postgres/table owner) nomidan ishlaydi,
--     ya'ni RLS chaqiruvchi emas, view egasi uchun tekshiriladi. Bu
--     yerda ANIQ chaqiruvchi (auth.uid()) asosida filtrlanishi SHART
--     bo'lgani uchun security_invoker=true qo'yilgan.
-- ---------------------------------------------------------------------
create or replace view v_my_notifications
  with (security_invoker = true)
as
select
  n.*,
  (unr.user_id is not null) as is_read_by_me
from notifications n
left join user_notification_reads unr
  on unr.notification_id = n.id and unr.user_id = auth.uid()
order by n.created_at desc;

comment on view v_my_notifications is
  'Joriy foydalanuvchi (auth.uid()) nuqtai nazaridan notifications ro''yxati, har biriga is_read_by_me bayrog''i bilan. listNotificationsAction()/markNotificationReadAction() endi notifications o''rniga shu view + user_notification_reads''dan foydalanishi kerak.';

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
--
-- NIMA TUZATILDI:
--   1) `deliveries.order_id` UNIQUE — bitta orderga bitta delivery
--      DB darajasida kafolatlandi.
--   2) `user_notification_reads` + `v_my_notifications` — har bir
--      foydalanuvchi xabarlarni mustaqil "o'qilgan" deb belgilashi
--      mumkin bo'ldi.
--
-- QAYSI RISK KAMAYDI:
--   - assignCourierAction'dagi TOCTOU race-condition (ikkita delivery
--     yozuvi bitta orderga) endi DB darajasida MUMKIN EMAS.
--   - "Kam qoldiq"/"muddati tugayotgan" kabi MUHIM operatsion xabarlar
--     endi bitta xodim ko'rgani bilan boshqalar uchun yo'qolib
--     qolmaydi — har bir omborchi/kassir/operator o'zi ko'rmaguncha
--     xabar ular uchun "o'qilmagan" bo'lib qoladi.
--
-- QAYSI ACTIONLAR YANGILANISHI KERAK:
--   - `operations.ts` → `assignCourierAction()`: "tekshir-keyin-yoz"
--     ikki bosqichli mantiq o'rniga `.upsert(payload, { onConflict:
--     'order_id' })` ishlatilishi kerak (pastda yangilandi).
--   - `operations.ts` → `listNotificationsAction()`: `notifications`
--     jadvali o'rniga `v_my_notifications` view'ini so'rashi kerak.
--   - `operations.ts` → `markNotificationReadAction()`: `notifications.
--     is_read`ni UPDATE qilish o'rniga `user_notification_reads`ga
--     INSERT qilishi kerak (pastda yangilandi).
-- =====================================================================
