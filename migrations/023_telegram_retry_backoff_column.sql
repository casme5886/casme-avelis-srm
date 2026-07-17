-- =====================================================================
-- 023_telegram_retry_backoff_column.sql
-- Telegram retry-navbati uchun ZARUR bo'lgan yagona sxema qo'shimchasi:
-- eksponensial backoff'ni hisoblash uchun "oxirgi urinish vaqti".
-- =====================================================================

alter table telegram_outbox add column if not exists last_attempted_at timestamptz;

comment on column telegram_outbox.last_attempted_at is
  'Oxirgi yuborish/qayta-urinish vaqti. Retry-cron shu qiymat asosida eksponensial backoff (2^attempts daqiqa) hisoblaydi — juda tez-tez qayta urinishning oldini oladi.';

-- record_telegram_failure() endi last_attempted_at'ni ham yangilaydi
-- (bir xil imzo — CREATE OR REPLACE xavfsiz, orphan qoldirmaydi).
create or replace function record_telegram_failure(
  p_outbox_id uuid,
  p_error     text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chat_id bigint;
begin
  update telegram_outbox
    set status = 'failed',
        attempts = attempts + 1,
        last_error = p_error,
        last_attempted_at = now()
    where id = p_outbox_id
    returning chat_id into v_chat_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('telegram_outbox', p_outbox_id, 'telegram_send_failed',
    jsonb_build_object('chat_id', v_chat_id, 'error', p_error), null);
end;
$$;

-- =====================================================================
-- ARCHITECTURE REVIEW
-- =====================================================================
-- Bu — ATAYLAB minimal migratsiya: FAQAT 1 ustun + 1 funksiya
-- yangilanishi (bir xil imzo, orphan xavfi yo'q — yuqoridagi 022-patch
-- darsi hisobga olindi). Yangi biznes qoida emas — mavjud
-- record_telegram_failure() ning o'zi allaqachon "har bir urinishni
-- belgilash" vazifasini bajaradi, endi VAQTNI HAM belgilaydi.
-- =====================================================================
