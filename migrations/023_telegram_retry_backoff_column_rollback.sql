-- =====================================================================
-- 023_telegram_retry_backoff_column_rollback.sql
-- =====================================================================

-- record_telegram_failure()ni last_attempted_at'siz asl holatiga qaytarish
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
        last_error = p_error
    where id = p_outbox_id
    returning chat_id into v_chat_id;

  insert into audit_logs (table_name, record_id, action, new_data, user_id)
  values ('telegram_outbox', p_outbox_id, 'telegram_send_failed',
    jsonb_build_object('chat_id', v_chat_id, 'error', p_error), null);
end;
$$;

alter table telegram_outbox drop column if exists last_attempted_at;
