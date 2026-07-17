-- =====================================================================
-- 009_admin_security_patches.sql
-- admin.ts xavfsizlik bo'shliqlarini yopish:
--   1) audit_logs uchun admin-only INSERT policy
--   2) profiles uchun "oxirgi admin" va "o'z-o'zini deaktivatsiya" himoyasi
-- =====================================================================

-- =====================================================================
-- 1. audit_logs — ADMIN UCHUN INSERT POLICY
--    Bundan keyin admin.ts'dagi logAdminAudit() oddiy (RLS-bo'ysunuvchi)
--    createClient() orqali ham audit_logs'ga yoza oladi — service-role
--    client kerak bo'lmaydi.
--
--    ESLATMA: bu policy boshqa SECURITY DEFINER funksiyalar (masalan
--    create_order_core, approve_price_change) ichidagi audit_logs
--    yozuvlariga TA'SIR QILMAYDI — ular RLS'ni allaqachon bypass qiladi
--    (DEFINER tabiati). Bu policy FAQAT oddiy, RLS-bo'ysunuvchi client
--    orqali kelgan to'g'ridan-to'g'ri INSERT'lar uchun amal qiladi.
-- =====================================================================
create policy "audit_logs_insert_admin" on audit_logs
  for insert
  with check (get_my_role() = 'admin');

comment on policy "audit_logs_insert_admin" on audit_logs is
  'Faqat admin roli oddiy (RLS-bo''ysunuvchi) client orqali audit_logs''ga yoza oladi. SECURITY DEFINER funksiyalar ichidagi yozuvlar bu policy''ga bog''liq emas (RLS''ni allaqachon bypass qiladi).';

-- =====================================================================
-- 2. PROFILES — OXIRGI ADMIN VA O'Z-O'ZINI DEAKTIVATSIYA HIMOYASI
--
--    Ikkala himoya ham BITTA trigger funksiyasida, chunki ikkalasi ham
--    bir xil ustunlar (role, is_active) o'zgarishida tekshiriladi va
--    bir xil "profiles jadvali himoyasi" mas'uliyatiga tegishli (SRP —
--    "profil himoyasi" bitta vazifa sifatida qaraladi).
--
--    Column-level trigger (`before update OF role, is_active`) — faqat
--    shu ikki ustun o'zgarganda ishga tushadi, boshqa profil
--    yangilanishlarida (masalan full_name) ortiqcha ishlamaydi.
-- =====================================================================
create or replace function guard_admin_protection()
returns trigger
language plpgsql
as $$
declare
  v_other_active_admins int;
begin
  -- ---------------------------------------------------------------
  -- 2.1 O'Z-O'ZINI DEAKTIVATSIYA QILISHNI BLOKLASH
  --     auth.uid() — joriy so'rovni yuborayotgan foydalanuvchi.
  --     Bu FAQAT oddiy (RLS-bo'ysunuvchi) client orqali kelgan
  --     so'rovlarda ma'noli — service-role orqali kelsa auth.uid()
  --     NULL bo'ladi va bu tekshiruv o'tkazib yuboriladi (bu qasddan —
  --     service-role faqat webhook/cron uchun, xodimlar boshqaruvida
  --     ishlatilmaydi).
  -- ---------------------------------------------------------------
  if auth.uid() = old.id and old.is_active = true and new.is_active = false then
    raise exception 'O''zingizni-o''zingiz deaktivatsiya qila olmaysiz'
      using errcode = 'P0001';
  end if;

  -- ---------------------------------------------------------------
  -- 2.2 OXIRGI FAOL ADMINNI HIMOYALASH
  --     Agar bu qator hozir "faol admin" bo'lsa va o'zgarish uni
  --     shu holatdan chiqarsa (rol boshqasiga o'tsa YOKI deaktivatsiya
  --     qilinsa) — tizimda BOSHQA faol admin qolayotganini tekshiradi.
  -- ---------------------------------------------------------------
  if old.role = 'admin' and old.is_active = true
     and (new.role is distinct from 'admin' or new.is_active = false) then

    select count(*) into v_other_active_admins
    from profiles
    where role = 'admin' and is_active = true and id <> old.id;

    if v_other_active_admins = 0 then
      raise exception
        'Tizimda oxirgi faol admin shu foydalanuvchi. Uni boshqa rolga '
        'o''tkazish yoki deaktivatsiya qilish taqiqlangan — avval '
        'boshqa foydalanuvchini admin qiling.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

comment on function guard_admin_protection() is
  'profiles.role/is_active o''zgarishida ikkita qoidani tekshiradi: (1) foydalanuvchi o''zini-o''zi deaktivatsiya qila olmaydi, (2) tizimdagi OXIRGI faol adminni boshqa rolga o''tkazish yoki deaktivatsiya qilib bo''lmaydi.';

create trigger trg_guard_admin_protection
  before update of role, is_active on profiles
  for each row execute function guard_admin_protection();

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
--
-- NIMA O'ZGARDI:
--   1) audit_logs endi admin uchun to'g'ridan-to'g'ri (RLS orqali)
--      yozilishi mumkin — service-role ehtiyoji yo'qoldi.
--   2) profiles jadvaliga ikkita DB-DARAJASIDAGI (ilova kodiga
--      bog'liq bo'lmagan) himoya trigger orqali qo'shildi.
--
-- SECURITY RISK QANDAY KAMAYDI:
--   - Avval: admin.ts'dagi JS tekshiruvlari (`if (employeeId === user.id)`)
--     YAGONA himoya edi — agar kimdir to'g'ridan-to'g'ri Supabase RPC/
--     REST orqali (Server Action'ni chetlab) profiles'ni yangilasa,
--     hech narsa uni to'xtatmasdi.
--   - Endi: himoya DB TRIGGER darajasida — QAYSI YO'L bilan (Server
--     Action, to'g'ridan-to'g'ri client, kelajakdagi boshqa RPC) UPDATE
--     kelishidan qat'iy nazar, "oxirgi admin" va "o'z-o'zini
--     deaktivatsiya" holatlari har doim bloklanadi.
--   - `audit_logs` uchun aniq INSERT policy — avval bu jadvalga
--     to'g'ridan-to'g'ri yozish UMUMAN mumkin emas edi (policy yo'qligi
--     sababli avtomatik rad etilardi), bu esa admin.ts'ni "vaqtinchalik"
--     service-role ishlatishga majburlagan edi — endi to'g'ri, kamroq
--     imtiyozli yechim bilan almashtirildi.
--
-- admin.ts'DA YANGILANISHI KERAK BO'LGAN JOYLAR:
--   - `logAdminAudit()` funksiyasi: `createAdminClient()` import va
--     chaqiruvi OLIB TASHLANADI, o'rniga `createClient()` (oddiy,
--     RLS-bo'ysunuvchi server client) ishlatiladi.
--   - `updateEmployeeRoleAction`/`deactivateEmployeeAction`dagi qo'lda
--     yozilgan "o'zini-o'zi" JS tekshiruvlari QOLDIRILISHI TAVSIYA
--     ETILADI (ilova darajasida tezroq, tushunarliroq xato xabari
--     beradi — DB trigger esa ikkinchi, yakuniy qatlam sifatida
--     ishlaydi). Ikkalasi bir-birini takrorlamaydi, balki mustahkamlaydi.
-- =====================================================================
