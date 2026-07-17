# Casme & Avelis — SRM/ERP

Kosmetika savdosi (Casme Savdo, Avelis Savdo — onlayn kanallar; + offline do'kon) uchun to'liq boshqaruv tizimi: POS, ombor, buyurtmalar, mijozlar, hisobotlar, Telegram bot va boshqalar.

**Texnologiyalar:** Next.js 14 (App Router) · TypeScript · Tailwind CSS · Supabase (PostgreSQL + Auth + Storage) · Zod · Vitest · Playwright

---

## 1. O'rnatish

```bash
npm install
```

---

## 2. `.env.local` yaratish

```bash
cp .env.example .env.local
```

`.env.local` faylini ochib, quyidagi **8 ta** o'zgaruvchini to'ldiring:

| O'zgaruvchi | Qayerdan olinadi |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Dashboard → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Project Settings → API → `anon public` kaliti |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Project Settings → API → `service_role` kaliti ⚠️ **maxfiy** |
| `CASME_WEBHOOK_SECRET` | Casme integratsiya jamoasi bilan birgalikda belgilanadi |
| `AVELIS_WEBHOOK_SECRET` | Avelis integratsiya jamoasi bilan birgalikda belgilanadi |
| `CRON_SECRET` | O'zingiz generatsiya qiling: `openssl rand -hex 32` |
| `TELEGRAM_BOT_TOKEN` | [@BotFather](https://t.me/BotFather) orqali yangi bot yaratib oling |
| `TELEGRAM_WEBHOOK_SECRET` | O'zingiz generatsiya qiling: `openssl rand -hex 32` |

Agar hali Supabase loyihangiz bo'lmasa: [supabase.com/dashboard](https://supabase.com/dashboard) → **New Project**.

---

## 3. Database — migratsiyalarni ishga tushirish

Barcha SQL fayllar loyiha ichida, **`migrations/`** papkasida. Supabase Dashboard → **SQL Editor**ga o'ting va `migrations/README.md`da ko'rsatilgan **ANIQ tartibda**, bittalab ishga tushiring (24 fayl, `001`dan `024`gacha — `007a` alohida, `007`dan oldin).

Tezroq yo'l — Supabase CLI bilan (agar o'rnatilgan bo'lsa):

```bash
supabase link --project-ref <sizning-project-ref>
for f in migrations/0*.sql; do
  echo "=== $f ==="
  supabase db execute --file "$f"
done
```

Tasdiqlash so'rovi `migrations/README.md`da bor.

### Boshlang'ich ma'lumotlar (seed)

`017_seed_data.sql` (yuqoridagi tartibda allaqachon ishga tushirilgan) — 1 filial, 1 ombor, 10 kassa yaratadi.

Xodimlarni yaratish uchun (Supabase Auth Admin API talab qilingani sababli SQL orqali bo'lmaydi):

```bash
npm run seed:users
```

Bu `admin@casme.uz`, `menejer@casme.uz`, `kassir@casme.uz`, `operator@casme.uz` hisoblarini yaratadi — vaqtinchalik parollar terminalga chiqadi. Ularni birinchi kirishdan keyin **Profil** sahifasidan yoki admin orqali almashtiring.

---

## 4. `npm run dev` — localhostda ishga tushirish

```bash
npm run dev
```

Brauzerda oching: **http://localhost:3000** → avtomatik `/login`ga yo'naltiriladi.

`npm run seed:users` orqali yaratilgan hisoblardan biri bilan kiring.

### Boshqa foydali buyruqlar

```bash
npm run build          # production build
npm run start           # production serverni ishga tushirish (build'dan keyin)
npm run lint             # ESLint
npm run typecheck        # TypeScript tekshiruvi (build qilmasdan)
npm test                 # Vitest — unit + integration testlar
npm run test:coverage    # + coverage hisoboti (coverage/index.html)
npm run test:e2e         # Playwright E2E (tests/e2e/README.md'ga qarang — alohida sozlash talab qiladi)
npm run test:all         # typecheck + lint + test:coverage — bitta buyruqda
```

### Telegram bot (ixtiyoriy, lokal ishlab chiqishda)

Lokal `localhost` tashqi internetdan ko'rinmagani uchun Telegram webhook'ni faqat **deploy qilingandan keyin** (haqiqiy domen bilan) ro'yxatdan o'tkazish mumkin — 6-bo'limga qarang. Lokal muhitda bot funksiyasisiz qolgan hamma narsa (savdo, ombor, hisobotlar) to'liq ishlaydi.

---

## 5. Birinchi kirish va tekshirish

1. `npm run seed:users` orqali yaratilgan `admin@casme.uz` bilan kiring.
2. `/dashboard` — asosiy sahifa ochilishi kerak.
3. To'liq QA tekshiruvi uchun loyihaga ilova qilingan **QA test rejasi**dagi 25 bo'limni (Login, Rollar, Products, Orders, POS va h.k.) qo'lda yoki avtomatik testlar (`npm test`, `npm run test:e2e`) orqali tekshiring.

---

## 6. Production Deployment

### 6.1 — Supabase Production

1. Production uchun **alohida** Supabase loyihasi yarating (local/staging'dan mustaqil).
2. **Database → Extensions** — `pgcrypto` va `btree_gist` yoqilganini tasdiqlang.
3. `migrations/` papkasidagi barcha 24 faylni **aynan shu tartibda** ishga tushiring (3-bo'limdagi kabi).
4. **Storage → company-assets** bucket — public ekanini, max fayl hajmi 5MB ga sozlanganini tekshiring (migratsiyalar buni avtomatik yaratadi).

### 6.2 — TypeScript turlarini yangilash (agar sxema o'zgargan bo'lsa)

Loyihadagi `lib/types/database.types.ts` — local to'liq sxemadan generatsiya qilingan **haqiqiy** fayl. Agar production'da sxema local'dan farq qilsa (masalan qo'shimcha migratsiya qildingiz), qayta generatsiya qiling:

```bash
npx supabase gen types typescript --project-id <sizning-project-ref> --schema public > lib/types/database.types.ts
```

### 6.3 — Vercel'ga deploy

1. GitHub repo'ni [vercel.com](https://vercel.com) → **Import Project** orqali ulang.
2. **Project → Settings → Environment Variables** — 2-bo'limdagi barcha 8 ta o'zgaruvchini **Production** muhitiga qo'shing.
3. **Deploy**.
4. Build sozlamalari standart (`next build`) — qo'shimcha sozlash shart emas (`next.config.js` allaqachon Supabase Storage rasm domenlarini va Server Action body-limitini to'g'ri sozlagan).

### 6.4 — Domain va SSL

1. Vercel → **Settings → Domains** → domeningizni qo'shing.
2. Domen provayderingizda Vercel ko'rsatgan DNS yozuvini sozlang.
3. SSL — Vercel tomonidan **avtomatik** (Let's Encrypt), qo'shimcha ish talab qilmaydi.

### 6.5 — Telegram bot webhook'ini ro'yxatdan o'tkazish

Domen tayyor bo'lgach, **bir marta**:

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<sizning-domeningiz>/api/webhooks/telegram",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET qiymati>",
    "allowed_updates": ["message", "callback_query"]
  }'
```

Tasdiqlash: `https://api.telegram.org/bot<TOKEN>/getWebhookInfo`

### 6.6 — Cron Job'lar

`vercel.json`da **6 ta** cron allaqachon sozlangan — Vercel'ga deploy qilinganda **avtomatik** faollashadi (qo'shimcha ish shart emas):

| Route | Jadval (UTC) | Vazifa |
|---|---|---|
| `/api/cron/low-stock` | 06:00 | Kam qoldiq tekshiruvi + Telegram |
| `/api/cron/expiring-batches` | 06:30 | Muddat tekshiruvi + Telegram |
| `/api/cron/storage-cleanup` | 03:00 | O'chirilgan rasm fayllarini tozalash |
| `/api/cron/telegram-daily-report` | 18:00 | Kunlik savdo hisoboti |
| `/api/cron/debt-reminder` | 09:00 | Qarzdorlar eslatmasi |
| `/api/cron/telegram-retry` | Har 15 daqiqada | Muvaffaqiyatsiz Telegram xabarlarini qayta urinish |

### 6.7 — Casme/Avelis integratsiyasi

Ularga webhook URL'larini bering:
- `https://<domen>/api/webhooks/casme`
- `https://<domen>/api/webhooks/avelis`

### 6.8 — CI/CD (avtomatik testlar)

`.github/workflows/ci.yml` — har bir push/PR'da avtomatik ishga tushadi: typecheck → lint → unit/integration testlar (coverage bilan) → production build → (ixtiyoriy) E2E. Batafsil: `TESTING.md`.

### 6.9 — Yakuniy checklist

- [ ] Barcha 24 migratsiya production Supabase'da ishga tushirilgan
- [ ] `company-assets` bucket public, 5MB limit
- [ ] Barcha 8 environment variable Vercel Production muhitida
- [ ] Birinchi deploy muvaffaqiyatli
- [ ] Telegram webhook ro'yxatdan o'tgan va `getWebhookInfo` orqali tasdiqlangan
- [ ] Vercel Dashboard'da barcha 6 cron ko'rinadi
- [ ] Domen ulangan, SSL faol
- [ ] `npm run seed:users` ishga tushirilgan, vaqtinchalik parollar almashtirilgan
- [ ] Admin sifatida `/login` orqali kirish sinaldi

---

## 7. Loyiha tuzilishi

```
app/
  (auth)/login/                    — login sahifasi
  (dashboard)/                     — asosiy ilova (Sidebar+Topbar shell ichida)
    dashboard/, products/, orders/, customers/, suppliers/,
    warehouse/, pos/, accounting/, reports/, promotions/,
    gift-cards/, notifications/, employees/, settings/, profile/
  api/
    webhooks/{casme,avelis,telegram}/  — tashqi integratsiya endpoint'lari
    cron/{low-stock,expiring-batches,storage-cleanup,
          telegram-daily-report,debt-reminder,telegram-retry}/

components/
  ui/            — Button, Badge, Card, Input, Modal, Dropdown, Alert, Toast, Skeleton...
  layout/        — Sidebar, Topbar, MobileNavDrawer
  dashboard/, products/, orders/, customers/, suppliers/,
  warehouse/, pos/, notifications/, profile/, theme/  — domen-maxsus komponentlar

lib/
  supabase/      — client.ts / server.ts / admin.ts (uch xil Supabase client)
  auth/          — getCurrentUser(), requireRole(), requireAuth()
  actions/       — BARCHA Server Actions, domen bo'yicha fayllarga bo'lingan
                   (products.ts, orders.ts, pos.ts, customers.ts, warehouse.ts,
                   suppliers.ts, reports.ts, accounting.ts, employees.ts,
                   commerce.ts, operations.ts, admin.ts, product-images.ts)
  telegram/      — client.ts (Bot API), notify.ts, templates.ts, logger.ts, commands.ts
  webhooks/      — signature.ts (HMAC), audit.ts (xato-loglash)
  hooks/         — useFocusTrap, useToast
  types/         — database.types.ts (Supabase sxemasidan generatsiya qilingan)
  utils/         — zod-error.ts, export.ts, image-compress.ts, image-processing.ts

migrations/       — barcha 24 SQL migratsiya + rollback fayllar (tartib: migrations/README.md)
tests/
  unit/          — Vitest, sof funksiyalar
  integration/   — Vitest, mock-DB bilan real Server Action/Route Handler kodi
  e2e/           — Playwright, haqiqiy brauzer + test-Supabase
public/           — statik fayllar (favicon va h.k.)
```

**Eslatma:** loyiha Next.js App Router hamjamiyat konvensiyasiga amal qiladi — Server Actions `lib/actions/` ichida (alohida `actions/` papkasi emas), hook'lar `lib/hooks/`da, turlar `lib/types/`da joylashgan. Global stillar alohida `styles/` papkasi o'rniga App Router konvensiyasiga ko'ra `app/globals.css`da.

Har bir Server Action faylining boshida **RISK MATRIX** izohi bor — qaysi rol qaysi amalni bajara olishi aniq ko'rsatilgan.

---

## 8. Qo'shimcha hujjatlar

| Fayl | Mazmuni |
|---|---|
| `migrations/README.md` | Migratsiya tartibi va tasdiqlash so'rovlari |
| `TESTING.md` | Test infratuzilmasi — Vitest/Playwright/CI qatlamlari |
| `tests/e2e/README.md` | E2E testlarni ishga tushirish uchun test-Supabase sozlash |

---

## 9. Texnologik stack (to'liq)

**Runtime:** Next.js 14 · React 18 · TypeScript 5
**Backend:** Supabase (PostgreSQL 16, Auth, Storage) · Zod validatsiya
**UI:** Tailwind CSS · Lucide Icons · Recharts · Dark mode (CSS-variable asosida)
**Test:** Vitest (unit/integration, coverage) · Playwright (E2E) · GitHub Actions (CI/CD)
**Integratsiyalar:** Telegram Bot API · Casme/Avelis webhook (HMAC-SHA256) · Vercel Cron
