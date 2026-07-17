-- =====================================================================
-- 002_warehouse_batch_rollback.sql
-- 002_warehouse_batch.sql'ni BEKOR QILISH
-- Tartib: trigger -> funksiya -> jadval -> tip
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TRIGGERLARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop trigger if exists trg_guard_warehouse_stock_update on warehouse_stock;
drop trigger if exists trg_guard_warehouse_stock_delete on warehouse_stock;
drop trigger if exists trg_allocations_updated_at on channel_stock_allocations;
drop trigger if exists trg_reservations_updated_at on stock_reservations;
drop trigger if exists trg_po_updated_at on purchase_orders;

-- ---------------------------------------------------------------------
-- 2. FUNKSIYALARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop function if exists receive_purchase_order(uuid, uuid);
drop function if exists reserve_stock(uuid, uuid, order_channel, uuid, numeric, timestamptz);
drop function if exists release_reservation(uuid);
drop function if exists fulfill_reservation(uuid);
drop function if exists receive_stock_batch(uuid, uuid, numeric, numeric, text, text, date, date, uuid, uuid, uuid);
drop function if exists consume_stock_fifo_fefo(uuid, uuid, numeric, movement_reason, uuid, uuid);
drop function if exists guard_warehouse_stock_write();
drop function if exists recalculate_warehouse_stock(uuid, uuid);

-- ---------------------------------------------------------------------
-- 3. JADVALLARNI O'CHIRISH (FK-xavfsiz tartibda, CASCADE bilan)
-- ---------------------------------------------------------------------
drop table if exists product_serials cascade;
drop table if exists stock_movements cascade;
drop table if exists stock_reservations cascade;
drop table if exists channel_stock_allocations cascade;
drop table if exists warehouse_stock cascade;
drop table if exists stock_batches cascade;
drop table if exists purchase_order_items cascade;
drop table if exists purchase_orders cascade;

-- ---------------------------------------------------------------------
-- 4. TIPLARNI O'CHIRISH
-- ---------------------------------------------------------------------
drop type if exists movement_type;
drop type if exists movement_reason;
drop type if exists po_status;
drop type if exists reservation_status;
drop type if exists serial_status;

-- =====================================================================
-- TEKSHIRUV IZOHI
-- =====================================================================
-- - Barcha ombor/batch/rezervatsiya/purchase order jadvallari va
--   funksiyalari to'liq o'chirildi.
-- - PATCH QILINDI (final review'dan oldin): 002_warehouse_batch.sql'da
--   uchta forward-reference xatosi bor edi — product_serials.order_item_id,
--   stock_movements.related_order_id va stock_reservations.order_id
--   barchasi hali mavjud bo'lmagan `orders`/`order_items` jadvallariga
--   inline REFERENCES bilan yozilgan edi. Barchasi 002'dan olib tashlanib,
--   tegishli ALTER TABLE...ADD CONSTRAINT ko'rinishida 003_orders_pos.sql'ga
--   (orders/order_items yaratilgandan KEYIN) ko'chirildi.
-- - Bu rollback fayli bu muammoga umuman duch kelmaydi, chunki CASCADE
--   barcha bog'liq obyektlarni (jumladan keyinroq qo'shilgan FK'larni)
--   avtomatik tozalaydi.
-- =====================================================================
