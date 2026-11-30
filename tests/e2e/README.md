# E2E Testlar — Sozlash Qo'llanmasi

Bu testlar **haqiqiy brauzerda, haqiqiy (test/staging) Supabase loyihasiga** ulanib ishlaydi — Vitest'dagi kabi mock qilinmaydi, chunki maqsad haqiqiy foydalanuvchi oqimini (login → sahifalar → amallar) uchidan-uchigacha tekshirish.

## Talab qilinadigan sozlash (ishga tushirishdan oldin, BIR MARTA)

1. Alohida **test/staging Supabase loyihasi** (production'dan MUSTAQIL — E2E testlar ma'lumot yaratadi/o'zgartiradi).
2. `001`→`024` barcha migratsiyalarni shu loyihada ishga tushiring (`PRODUCTION_DEPLOY_GUIDE.md`dagi tartibda).
3. `.env.test.local` fayl yarating (repo ildizida, `.gitignore`da allaqachon bloklangan):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<test-loyiha>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<test-anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<test-service-role-key>
   ```
4. Test xodimlarni yarating:
   ```
   npm run seed:users
   ```
   Bu quyidagi hisoblarni yaratadi (E2E testlar ATAYLAB shu email'larni kutadi):
   - `admin@merko.uz` — admin
   - `menejer@merko.uz` — menejer
   - `kassir@merko.uz` — kassir

   Vaqtinchalik parollar konsolga chiqadi — `tests/e2e/.auth/credentials.json`ga qo'lda yozing (namuna: `credentials.example.json`) yoki muhit o'zgaruvchisi orqali bering:
   ```
   E2E_ADMIN_PASSWORD=...
   E2E_MENEJER_PASSWORD=...
   E2E_KASSIR_PASSWORD=...
   ```

## Ishga tushirish

```bash
npx playwright install --with-deps chromium   # bir martalik, brauzer binarysi
npm run test:e2e                              # barcha E2E testlar
npm run test:e2e -- --ui                      # interaktiv rejim (lokal debug uchun qulay)
npm run test:e2e -- tests/e2e/login.spec.ts   # bitta fayl
```

## ⚠️ Muhim

- E2E testlar **haqiqiy ma'lumot yozadi** (masalan yangi mijoz/mahsulot yaratish testlari) — hech qachon **production** Supabase loyihasiga qarshi ishga tushirmang.
- CI muhitida bu testlar `E2E_BASE_URL`, `NEXT_PUBLIC_SUPABASE_*` va `E2E_*_PASSWORD` sirlarini GitHub Actions Secrets orqali oladi (`.github/workflows/ci.yml`ga qarang).
- Agar test-Supabase loyihasi sozlanmagan bo'lsa, E2E bosqichi CI'da **o'tkazib yuboriladi** (typecheck/lint/unit-test bosqichlari baribir ishlaydi) — pastdagi ish oqimida ko'ring.
