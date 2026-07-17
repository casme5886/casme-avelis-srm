-- =====================================================================
-- 020_telegram_bot_rollback.sql
-- 020_telegram_bot.sql'ni to'liq bekor qiladi. Teskari tartibda
-- (bog'liqliklar hurmat qilingan holda).
-- =====================================================================

drop function if exists record_telegram_failure(uuid, text);
drop function if exists link_telegram_user(text, bigint, text, text, text);

drop policy if exists "telegram_outbox_select" on telegram_outbox;
drop policy if exists "telegram_link_tokens_insert" on telegram_link_tokens;
drop policy if exists "telegram_link_tokens_select" on telegram_link_tokens;
drop policy if exists "telegram_users_update" on telegram_users;
drop policy if exists "telegram_users_select" on telegram_users;

drop table if exists telegram_outbox;
drop table if exists telegram_link_tokens;
drop table if exists telegram_users;

-- ESLATMA: bu rollback audit_logs'dagi 'telegram_users'/'telegram_outbox'
-- table_name'li yozuvlarni ATAYLAB O'CHIRMAYDI — audit tarixi hech
-- qachon rollback bilan yo'qotilmasligi kerak (boshqa barcha
-- rollback'larimizdagi bir xil tamoyil).
