-- Power-Ups: Voice-over (ElevenLabs) (2026-12-24). The board's default voice
-- and model live in settings: {voice_id, voice_name, model_id}. The app calls
-- ElevenLabs with the server's ELEVENLABS_API_KEY and saves the MP3 into the
-- card's voice-over slot.
alter table public.board_powerups drop constraint if exists board_powerups_kind_check;
alter table public.board_powerups add constraint board_powerups_kind_check
  check (kind in ('discord', 'youtube', 'calendar', 'repeater', 'aging', 'voice'));

create or replace function public.set_powerup(p_board uuid, p_kind text, p_enabled boolean, p_settings jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.board_powerups; v_settings jsonb;
begin
  if not private.can_manage_board(p_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  if p_kind not in ('discord', 'youtube', 'calendar', 'repeater', 'aging', 'voice') then
    raise exception 'Unknown Power-Up.' using errcode = '22023';
  end if;
  select * into v_row from public.board_powerups where board_id = p_board and kind = p_kind;
  v_settings := coalesce(v_row.settings, '{}'::jsonb);
  if p_kind = 'aging' then
    v_settings := jsonb_build_object('speed',
      case when coalesce(p_settings ->> 'speed', v_settings ->> 'speed') = 'fast' then 'fast' else 'normal' end);
  end if;
  if p_kind = 'voice' and p_settings is not null then
    if coalesce(p_settings ->> 'voice_id', '') !~ '^[A-Za-z0-9]{8,40}$' then
      raise exception 'Pick a voice.' using errcode = '22023';
    end if;
    if coalesce(p_settings ->> 'model_id', '') not in ('eleven_multilingual_v2', 'eleven_v3', 'eleven_flash_v2_5', 'eleven_v4') then
      raise exception 'Pick a voice model.' using errcode = '22023';
    end if;
    v_settings := jsonb_build_object('voice_id', p_settings ->> 'voice_id',
      'voice_name', left(coalesce(p_settings ->> 'voice_name', ''), 80), 'model_id', p_settings ->> 'model_id');
  end if;
  if p_kind = 'discord' and p_enabled and not exists (select 1 from public.webhooks where powerup_board = p_board) then
    raise exception 'Add a Discord webhook link first.' using errcode = '22023';
  end if;
  insert into public.board_powerups (board_id, kind, enabled, settings, secret, updated_by)
  values (p_board, p_kind, p_enabled, v_settings,
          case when p_kind = 'calendar' then private.powerup_token() end, (select auth.uid()))
  on conflict (board_id, kind) do update
    set enabled = excluded.enabled, settings = excluded.settings, updated_by = excluded.updated_by, updated_at = now(),
        secret = case when public.board_powerups.kind = 'calendar'
                      then coalesce(public.board_powerups.secret, excluded.secret) else public.board_powerups.secret end;
  if p_kind = 'discord' then
    update public.webhooks set active = p_enabled where powerup_board = p_board;
  end if;
  if v_row.enabled is distinct from p_enabled then
    insert into public.activity (board_id, actor_id, action, data)
    values (p_board, (select auth.uid()), 'board.powerup', jsonb_build_object('kind', p_kind, 'on', p_enabled));
  end if;
end;
$$;
