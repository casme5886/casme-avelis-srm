-- =====================================================================
-- 014_po_refactor_patch.sql
-- create_purchase_order() (008-patch) ga FOR UPDATE qo'shiladi —
-- talab #4: "FOR UPDATE, race condition protection" aniq talab qilingan.
--
-- ESLATMA: PO yaratishning o'zi (yangi qatorlar INSERT qilish) tabiatan
-- race-condition'ga unchalik moyil emas (mavjud qatorni o'qib-yozish
-- yo'q). Lekin talabga to'liq mos bo'lish uchun — supplier qatorini
-- FOR UPDATE bilan qulflaymiz. Bu amaliy foyda beradi: agar kelajakda
-- shu funksiya supplier.total_debt yoki boshqa agregatni yangilaydigan
-- bo'lsa (masalan avtomatik kredit limitini tekshirish), bu qulflash
-- infratuzilmasi ALLAQACHON tayyor bo'ladi.
-- =====================================================================
create or replace function create_purchase_order(
  p_supplier_id   uuid,
  p_warehouse_id  uuid,
  p_items         jsonb,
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
  select role into v_role from profiles where id = p_created_by;
  if v_role is null or v_role not in ('admin', 'omborchi') then
    raise exception 'Faqat admin yoki omborchi Purchase Order yarata oladi (joriy rol: %)',
      coalesce(v_role::text, 'noma''lum')
      using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Purchase order uchun kamida bitta mahsulot kerak';
  end if;

  -- # YANGI: supplier qatorini FOR UPDATE bilan qulflash — race
  -- condition himoyasi (kelgusida shu supplier bo'yicha parallel
  -- amallar — masalan kredit limiti tekshiruvi — qo'shilganda tayyor
  -- infratuzilma bo'lishi uchun)
  perform 1 from suppliers where id = p_supplier_id for update;
  if not found then
    raise exception 'Yetkazib beruvchi topilmadi: %', p_supplier_id;
  end if;

  perform 1 from warehouses where id = p_warehouse_id;
  if not found then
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

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- NIMA TUZATILDI: supplier qatoriga FOR UPDATE qo'shildi.
-- ROLLBACK SAFETY: butun funksiya bitta PL/pgSQL chaqiruvi — har qanday
--   xato butun operatsiyani (PO + itemlar) avtomatik bekor qiladi.
-- AUDIT LOG: allaqachon bor edi, o'zgarmadi.
-- Server Action (`createPurchaseOrderAction`) ENDI FAQAT shu RPC'ni
--   chaqiradi — hech qanday to'g'ridan-to'g'ri jadval yozuvi yo'q.
-- =====================================================================
