-- =====================================================================
-- 024_cleanup_additional_orphaned_wrappers.sql
-- Re-audit jarayonida topildi: 022-patch faqat create_order_core()ning
-- o'zini tozaladi, lekin uning USTIDAGI ikkita "thin wrapper"
-- (create_pos_sale, create_online_order) ham xuddi shu sababdan
-- (004-patch promo/gift-card parametrlarini qo'shganda ESKI imzo
-- o'chirilmagan) ikkitadan versiyaga ega bo'lib qolgan edi.
--
-- XAVF: past (bu wrapperlar shunchaki create_order_core()ga uzatadi,
-- o'zlarining alohida xavfsizlik teshigi yo'q — lekin DB gigienasi
-- va "aynan bitta amaldagi versiya" tamoyili uchun tozalanadi).
--
-- TASDIQLANDI: `lib/actions/orders.ts`, `lib/actions/pos.ts`,
-- webhook route'lari — barchasi DOIM promo_code/gift_card
-- parametrlari bilan (yangi imzo) chaqiradi — bu DROP xavfsiz.
-- =====================================================================

drop function if exists create_online_order(
  order_channel, text, jsonb, uuid, jsonb, numeric, numeric, text, text, jsonb
);

drop function if exists create_pos_sale(
  uuid, uuid, uuid, jsonb, jsonb, uuid, numeric, numeric, uuid
);

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- DARS: bir funksiyani tozalaganda, uni CHAQIRUVCHI barcha "wrapper"
-- funksiyalarni ham tekshirish kerak — ular ham xuddi shu turdagi
-- orphan-versiya muammosiga ega bo'lishi mumkin. Bu patch shuni
-- to'liq yopadi: endi `create_order_core`, `create_pos_sale`,
-- `create_online_order` — HAR BIRIDAN FAQAT BITTADAN versiya bor.
-- =====================================================================
