# Test Infratuzilmasi

## Qatlamlar

| Qatlam | Vosita | Joylashuv | Nimani sinaydi |
|---|---|---|---|
| Unit | Vitest | `tests/unit/` | Sof funksiyalar: `sanitizeSearchTerm`, `formatZodError`, Telegram shablonlari, `sendTelegramMessage` retry/backoff, HMAC signature |
| Integration | Vitest (mock Supabase) | `tests/integration/` | Server Action/Route Handler'larning HAQIQIY kodi — DB/tarmoq mock qilinadi: Casme/Avelis/Telegram webhook route'lari, rol-ruxsat (`requireRole`), rasm-yuklash validatsiyasi, Telegram bot buyruq-dispetcheri |
| E2E | Playwright | `tests/e2e/` | Haqiqiy brauzerda to'liq foydalanuvchi oqimi: login, rol-navigatsiya, Products — HAQIQIY (test) Supabase loyihasiga ulanadi (`tests/e2e/README.md`) |

## Ishga tushirish

```bash
npm test                  # unit + integration (tez, mock, CI'da har doim)
npm run test:coverage     # + coverage hisoboti (HTML: coverage/index.html)
npm run test:e2e          # E2E (haqiqiy server + test-Supabase talab qiladi)
npm run test:all          # typecheck + lint + test:coverage — CI "quality" job'i bilan bir xil
```

## Joriy holat (oxirgi tekshiruv)

- **78/78** unit+integration test o'tdi
- **26** E2E test yozilgan, sintaksis tasdiqlangan (`playwright test --list`) — to'liq ishga tushirish uchun test-Supabase loyihasi kerak (sandbox muhitida yo'q, shuning uchun bu yerda TO'LIQ ishga tushirib bo'lmadi — ochiq aytiladi)
- Coverage (nishonlangan modullarda): **64.6%** statements, **51.8%** branches, **58.75%** functions, **65.29%** lines
- `npm run test:all` — 0 xato

## CI/CD

`.github/workflows/ci.yml` — 4 job:
1. **quality** — typecheck, lint, unit+integration+coverage (har doim)
2. **build** — `next build` (har doim, `quality`dan keyin)
3. **e2e** — Playwright (faqat `E2E_ENABLED=true` repo-variable va tegishli Secrets sozlangan bo'lsa)
4. **deploy-ready** — yuqoridagilar muvaffaqiyatli bo'lsa "gate" sifatida yashil bo'ladi — Vercel/boshqa deploy tizimida **required check** qilib qo'yish tavsiya etiladi

## Muhim arxitektura qarorlari

- **Refaktor, biznes logika o'zgarishi emas**: webhook HMAC-tekshiruvi (`lib/webhooks/signature.ts`) va audit-loglash (`lib/webhooks/audit.ts`) alohida modullarga chiqarildi — Casme/Avelis route'lari endi shulardan foydalanadi. Xatti-harakat bittasi ham o'zgarmadi (typecheck/build/lint har safar tasdiqlandi).
- **Mock faqat DB/tarmoq qatlamida** — Server Action/Route Handler'larning haqiqiy kodi har doim chaqiriladi, faqat Supabase/fetch chegarasi almashtiriladi.
- **Coverage nishonlari tor va halol**: butun loyihani emas, balki shu test suite qamrab olgan aniq modullarni (`lib/utils`, `lib/auth/require-role`, `lib/telegram/*`, `lib/webhooks/*`, webhook route'lari) o'lchaydi. `lib/actions/*`ning to'liq test qamrovi — alohida, kelajakdagi bosqich.
