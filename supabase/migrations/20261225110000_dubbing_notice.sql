-- Dubbing 🔔 (2026-12-25): the notification carries the board code (so it
-- links to the board's Dubbing page) and the language's name.
create or replace function private.dub_notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_code text; v_lang text;
begin
  if new.created_by is not null and new.status in ('ready', 'failed') and old.status = 'dubbing' then
    select b.code into v_code from public.boards b where b.id = new.board_id;
    v_lang := case new.target_lang
      when 'hi' then 'Hindi' when 'es' then 'Spanish' when 'pt' then 'Portuguese' when 'ar' then 'Arabic'
      when 'id' then 'Indonesian' when 'fr' then 'French' when 'de' then 'German' when 'it' then 'Italian'
      when 'ja' then 'Japanese' when 'ko' then 'Korean' when 'ru' then 'Russian' when 'tr' then 'Turkish'
      when 'ta' then 'Tamil' when 'bn' then 'Bengali' when 'ur' then 'Urdu' when 'fil' then 'Filipino'
      when 'pl' then 'Polish' when 'nl' then 'Dutch' else new.target_lang end;
    insert into public.notifications (user_id, board_id, card_id, kind, data, dedupe)
    values (new.created_by, new.board_id, new.card_id,
      case when new.status = 'ready' then 'dub_ready' else 'dub_failed' end,
      jsonb_build_object('title', new.title, 'lang', v_lang, 'code', v_code, 'error', new.error),
      'dub:' || new.id::text)
    on conflict (user_id, dedupe) do nothing;
  end if;
  return new;
end $$;
