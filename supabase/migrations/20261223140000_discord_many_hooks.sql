-- Power-Ups: several Discord webhooks per board (2026-12-23). Each has its
-- own name, link and updates. The Discord alerts switch turns all of the
-- board's Discord webhooks on or off. Replaces the one-webhook functions.

alter table public.webhooks add column powerup_board uuid references public.boards (id) on delete cascade;
create index webhooks_powerup_board on public.webhooks (powerup_board) where powerup_board is not null;
update public.webhooks w set powerup_board = p.board_id
from public.board_powerups p where p.webhook_id = w.id and p.kind = 'discord';
update public.board_powerups set webhook_id = null where kind = 'discord';
-- Discord webhooks now go with their board through powerup_board.
drop trigger if exists board_powerups_drop_hook on public.board_powerups;
drop function if exists private.powerup_drop_hook();

drop function if exists public.powerup_discord(uuid, text, text[], text);
drop function if exists public.powerup_discord_test(uuid);
drop function if exists public.powerup_discord_remove(uuid);

create function private.discord_events_ok(p_events text[]) returns boolean
language sql immutable set search_path = '' as $$
  select p_events is not null and cardinality(p_events) > 0 and p_events <@ array[
    'card.created', 'card.moved', 'card.ready_to_publish', 'card.completed', 'card.published', 'card.expiring']::text[]
$$;
create function private.discord_url_ok(p_url text) returns boolean
language sql immutable set search_path = '' as $$
  select p_url ~ '^https://((ptb|canary)\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$'
$$;

-- The board a Discord webhook belongs to, when you may manage it.
create function private.discord_hook_board(p_hook uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_board uuid;
begin
  select powerup_board into v_board from public.webhooks where id = p_hook and format = 'discord';
  if v_board is null or not private.can_read_board(v_board) then
    raise exception 'That Discord webhook no longer exists.' using errcode = 'P0002';
  end if;
  if not private.can_manage_board(v_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  return v_board;
end;
$$;

-- Adds a Discord webhook to the board (up to 10) and switches Discord alerts on.
create function public.powerup_discord_add(p_board uuid, p_name text, p_url text, p_events text[], p_base text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text := left(coalesce(nullif(btrim(p_name), ''), 'Discord'), 60);
        v_url text := btrim(coalesce(p_url, '')); v_base text := nullif(btrim(coalesce(p_base, '')), '');
begin
  if not private.can_manage_board(p_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  if not private.discord_url_ok(v_url) then
    raise exception 'That is not a Discord webhook link. In Discord: channel settings, Integrations, Webhooks, Copy Webhook URL.' using errcode = '22023';
  end if;
  if not private.discord_events_ok(p_events) then raise exception 'Pick at least one update to post.' using errcode = '22023'; end if;
  if exists (select 1 from public.webhooks where powerup_board = p_board and url = v_url) then
    raise exception 'That webhook is already added to this board.' using errcode = '22023';
  end if;
  if (select count(*) from public.webhooks where powerup_board = p_board) >= 10 then
    raise exception 'A board can have up to 10 Discord webhooks.' using errcode = '22023';
  end if;
  if v_base is not null and v_base !~ '^https?://[^\s/]+(:[0-9]+)?$' then v_base := null; end if;
  insert into public.webhooks (name, url, secret, events, board_ids, active, created_by, format, link_base, powerup_board)
  values (v_name, v_url, private.powerup_token(), p_events, array[p_board], true, (select auth.uid()), 'discord', v_base, p_board)
  returning id into v_id;
  insert into public.board_powerups (board_id, kind, enabled, updated_by)
  values (p_board, 'discord', true, (select auth.uid()))
  on conflict (board_id, kind) do update set enabled = true, updated_by = excluded.updated_by, updated_at = now();
  update public.webhooks set active = true where powerup_board = p_board;
  return v_id;
end;
$$;

-- Renames a Discord webhook, changes its updates, or its link (blank keeps it).
create function public.powerup_discord_update(p_hook uuid, p_name text, p_url text, p_events text[], p_base text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_board uuid := private.discord_hook_board(p_hook); v_url text := nullif(btrim(coalesce(p_url, '')), '');
        v_base text := nullif(btrim(coalesce(p_base, '')), '');
begin
  if v_url is not null and not private.discord_url_ok(v_url) then
    raise exception 'That is not a Discord webhook link. In Discord: channel settings, Integrations, Webhooks, Copy Webhook URL.' using errcode = '22023';
  end if;
  if not private.discord_events_ok(p_events) then raise exception 'Pick at least one update to post.' using errcode = '22023'; end if;
  if v_url is not null and exists (select 1 from public.webhooks where powerup_board = v_board and url = v_url and id <> p_hook) then
    raise exception 'That webhook is already added to this board.' using errcode = '22023';
  end if;
  if v_base is not null and v_base !~ '^https?://[^\s/]+(:[0-9]+)?$' then v_base := null; end if;
  update public.webhooks
    set name = left(coalesce(nullif(btrim(p_name), ''), name), 60), url = coalesce(v_url, url), events = p_events,
        link_base = coalesce(v_base, link_base)
  where id = p_hook;
end;
$$;

-- Deletes one Discord webhook; Discord alerts switch off when none is left.
create function public.powerup_discord_remove_hook(p_hook uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_board uuid := private.discord_hook_board(p_hook);
begin
  delete from public.webhooks where id = p_hook;
  if not exists (select 1 from public.webhooks where powerup_board = v_board) then
    update public.board_powerups set enabled = false, updated_by = (select auth.uid()), updated_at = now()
    where board_id = v_board and kind = 'discord';
  end if;
end;
$$;

-- Posts a test message through one Discord webhook.
create function public.powerup_discord_test_hook(p_hook uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_board uuid := private.discord_hook_board(p_hook);
begin
  perform private.webhook_emit('test', v_board, null, jsonb_build_object('board', (select name from public.boards where id = v_board)), p_hook);
end;
$$;

-- set_powerup: Discord on needs at least one webhook; the switch turns all of them on or off.
create or replace function public.set_powerup(p_board uuid, p_kind text, p_enabled boolean, p_settings jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.board_powerups; v_settings jsonb;
begin
  if not private.can_manage_board(p_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  if p_kind not in ('discord', 'youtube', 'calendar', 'repeater', 'aging') then
    raise exception 'Unknown Power-Up.' using errcode = '22023';
  end if;
  select * into v_row from public.board_powerups where board_id = p_board and kind = p_kind;
  v_settings := coalesce(v_row.settings, '{}'::jsonb);
  if p_kind = 'aging' then
    v_settings := jsonb_build_object('speed',
      case when coalesce(p_settings ->> 'speed', v_settings ->> 'speed') = 'fast' then 'fast' else 'normal' end);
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
  insert into public.activity (board_id, actor_id, action, data)
  values (p_board, (select auth.uid()), 'board.powerup', jsonb_build_object('kind', p_kind, 'on', p_enabled));
end;
$$;

-- powerup_details: the calendar token (anyone on the board) and the Discord webhooks (board admins).
create or replace function public.powerup_details(p_board uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cal text; v_hooks jsonb;
begin
  if not private.can_read_board(p_board) then
    raise exception 'That board no longer exists.' using errcode = 'P0002';
  end if;
  select secret into v_cal from public.board_powerups where board_id = p_board and kind = 'calendar' and enabled;
  if private.can_manage_board(p_board) then
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'hint', right(url, 4), 'events', events,
             'last_status', last_status, 'last_at', last_at) order by created_at), '[]'::jsonb)
    into v_hooks from public.webhooks where powerup_board = p_board;
  end if;
  return jsonb_build_object('calendar_token', v_cal, 'discord_hooks', v_hooks);
end;
$$;

revoke all on function public.powerup_discord_add(uuid, text, text, text[], text) from public, anon;
revoke all on function public.powerup_discord_update(uuid, text, text, text[], text) from public, anon;
revoke all on function public.powerup_discord_remove_hook(uuid) from public, anon;
revoke all on function public.powerup_discord_test_hook(uuid) from public, anon;
grant execute on function public.powerup_discord_add(uuid, text, text, text[], text) to authenticated;
grant execute on function public.powerup_discord_update(uuid, text, text, text[], text) to authenticated;
grant execute on function public.powerup_discord_remove_hook(uuid) to authenticated;
grant execute on function public.powerup_discord_test_hook(uuid) to authenticated;
