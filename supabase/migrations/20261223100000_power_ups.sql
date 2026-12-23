-- Rohtrello · Power-Ups (2026-12-23)
-- Built-in add-ons each board switches on or off in Board menu → Power-Ups.
--   discord  : posts card updates to a Discord channel (a Discord webhook link).
--              Runs on the Phase 7 webhook queue: a webhooks row with
--              format 'discord', limited to this board.
--   youtube  : views, likes and comments of published videos (filled by the
--              app with the YouTube Data API; this table only stores them).
--   calendar : a private .ics link for Google Calendar or Outlook.
--   repeater : cards that copy themselves on a schedule (card_repeats).
--   aging    : cards nobody has touched fade on the board (app only).
-- People can read a board's Power-Ups; changes go through the functions here.

-- ---------------------------------------------------------------- board_powerups
create table public.board_powerups (
  board_id    uuid not null references public.boards (id) on delete cascade,
  kind        text not null check (kind in ('discord', 'youtube', 'calendar', 'repeater', 'aging')),
  enabled     boolean not null default false,
  settings    jsonb not null default '{}'::jsonb,
  secret      text,                                                -- calendar link token (never readable by people)
  webhook_id  uuid references public.webhooks (id) on delete set null,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (board_id, kind)
);
alter table public.board_powerups enable row level security;
revoke all on public.board_powerups from anon, authenticated;
grant select (board_id, kind, enabled, settings, updated_at) on public.board_powerups to authenticated;
create policy board_powerups_read on public.board_powerups for select to authenticated
  using (private.can_read_board(board_id));

-- ---------------------------------------------------------------- webhooks: Discord format
alter table public.webhooks add column format text not null default 'rohtrello' check (format in ('rohtrello', 'discord'));
alter table public.webhooks add column link_base text check (link_base is null or link_base ~ '^https?://[^\s]+$');

-- A Discord webhook goes with its board's Power-Up.
create function private.powerup_drop_hook() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.webhooks where id = old.webhook_id and format = 'discord';
  return null;
end;
$$;
create trigger board_powerups_drop_hook after delete on public.board_powerups
  for each row when (old.webhook_id is not null) execute function private.powerup_drop_hook();

-- The Discord message for one event.
create function private.discord_body(p_event text, p_payload jsonb, p_base text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  c jsonb := coalesce(p_payload -> 'card', '{}'::jsonb);
  d jsonb := coalesce(p_payload -> 'data', '{}'::jsonb);
  v_text text; v_color int := 14753096; -- Rohtrello red
begin
  if p_event = 'test' then
    return jsonb_build_object('username', 'Rohtrello', 'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb),
      'embeds', jsonb_build_array(jsonb_build_object(
        'title', 'Rohtrello is connected',
        'description', 'Updates from the board ' || coalesce(p_payload ->> 'board', '') || ' will be posted in this channel.',
        'color', v_color)));
  end if;
  v_text := case p_event
    when 'card.created' then 'New card in ' || coalesce(c #>> '{list,name}', 'a list')
    when 'card.moved' then 'Moved from ' || coalesce(d #>> '{from_list,name}', '?') || ' to ' || coalesce(d #>> '{to_list,name}', '?')
    when 'card.ready_to_publish' then 'Ready to publish'
    when 'card.completed' then 'Marked complete'
    when 'card.published' then 'Published on YouTube: ' || coalesce(c ->> 'published_url', '')
    when 'card.expiring' then 'Will be deleted on '
      || to_char((d ->> 'expires_at')::timestamptz at time zone 'Asia/Kolkata', 'DD Mon YYYY') || ' by the 15-day rule'
    else p_event end;
  v_color := case p_event
    when 'card.published' then 3055195 when 'card.completed' then 3055195
    when 'card.ready_to_publish' then 15246103 when 'card.expiring' then 15246103
    else v_color end;
  return jsonb_build_object('username', 'Rohtrello', 'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb),
    'embeds', jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'title', left(coalesce(c ->> 'code', '') || ' · ' || coalesce(c ->> 'title', 'Untitled'), 250),
      'url', case when p_base is not null and c ? 'path' then p_base || (c ->> 'path') end,
      'description', left(v_text, 2000),
      'color', v_color,
      'footer', jsonb_build_object('text', coalesce(c #>> '{board,name}', 'Rohtrello')),
      'timestamp', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))));
end;
$$;

-- webhook_send: same as Phase 7, plus the Discord format (no signature; Discord's own message shape).
create or replace function private.webhook_send(p_delivery uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.webhook_deliveries; h public.webhooks; v_body jsonb; v_ts text; v_sig text; v_req bigint;
begin
  select * into d from public.webhook_deliveries where id = p_delivery for update;
  if not found or d.status in ('ok', 'failed') then return; end if;
  select * into h from public.webhooks where id = d.webhook_id;
  if not found or not h.active then
    update public.webhook_deliveries set status = 'failed', last_error = 'Webhook is switched off.', finished_at = now() where id = d.id;
    return;
  end if;
  begin
    if h.format = 'discord' then
      v_req := net.http_post(
        url := h.url,
        body := private.discord_body(d.event, d.payload, h.link_base),
        headers := jsonb_build_object('Content-Type', 'application/json', 'User-Agent', 'Rohtrello-Webhooks/1'),
        timeout_milliseconds := 10000);
    else
      v_body := jsonb_build_object('id', d.id, 'event', d.event, 'created_at', d.created_at, 'attempt', d.attempts + 1) || d.payload;
      v_ts := floor(extract(epoch from now()))::bigint::text;
      -- pg_net sends a jsonb body as body::text, so this is exactly the signed text.
      v_sig := encode(extensions.hmac(v_ts || '.' || v_body::text, h.secret, 'sha256'), 'hex');
      v_req := net.http_post(
        url := h.url,
        body := v_body,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'User-Agent', 'Rohtrello-Webhooks/1',
          'X-Rohtrello-Event', d.event,
          'X-Rohtrello-Delivery', d.id::text,
          'X-Rohtrello-Timestamp', v_ts,
          'X-Rohtrello-Signature', 'sha256=' || v_sig),
        timeout_milliseconds := 10000);
    end if;
  exception when others then
    update public.webhook_deliveries set attempts = attempts + 1, sent_at = now(), last_error = left(sqlerrm, 300) where id = d.id;
    perform private.webhook_failed(d.id, left(sqlerrm, 300), null);
    return;
  end;
  update public.webhook_deliveries
    set status = 'sending', request_id = v_req, sent_at = now(), attempts = attempts + 1
  where id = d.id;
end;
$$;

-- ---------------------------------------------------------------- switching Power-Ups
create function private.powerup_token() returns text
language sql volatile set search_path = '' as $$ select encode(extensions.gen_random_bytes(24), 'hex') $$;

-- On/off and settings. Discord needs its link first (powerup_discord).
create function public.set_powerup(p_board uuid, p_kind text, p_enabled boolean, p_settings jsonb default null) returns void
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
  if p_kind = 'discord' and p_enabled
     and (v_row.webhook_id is null or not exists (select 1 from public.webhooks where id = v_row.webhook_id)) then
    raise exception 'Paste the Discord webhook link first.' using errcode = '22023';
  end if;
  insert into public.board_powerups (board_id, kind, enabled, settings, secret, updated_by)
  values (p_board, p_kind, p_enabled, v_settings,
          case when p_kind = 'calendar' then private.powerup_token() end, (select auth.uid()))
  on conflict (board_id, kind) do update
    set enabled = excluded.enabled, settings = excluded.settings, updated_by = excluded.updated_by, updated_at = now(),
        secret = case when public.board_powerups.kind = 'calendar'
                      then coalesce(public.board_powerups.secret, excluded.secret) else public.board_powerups.secret end;
  if p_kind = 'discord' then
    update public.webhooks set active = p_enabled where id = v_row.webhook_id;
  end if;
  insert into public.activity (board_id, actor_id, action, data)
  values (p_board, (select auth.uid()), 'board.powerup', jsonb_build_object('kind', p_kind, 'on', p_enabled));
end;
$$;

-- Connects (or updates) Discord: the link, which updates to post, and the
-- address cards link to. A blank link keeps the saved one.
create function public.powerup_discord(p_board uuid, p_url text, p_events text[], p_base text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hook uuid; v_code text; v_url text := nullif(btrim(coalesce(p_url, '')), ''); v_base text := nullif(btrim(coalesce(p_base, '')), '');
begin
  if not private.can_manage_board(p_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  if p_events is null or cardinality(p_events) = 0 or not (p_events <@ array[
       'card.created', 'card.moved', 'card.ready_to_publish', 'card.completed', 'card.published', 'card.expiring']::text[]) then
    raise exception 'Pick at least one update to post.' using errcode = '22023';
  end if;
  if v_url is not null and v_url !~ '^https://((ptb|canary)\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$' then
    raise exception 'That is not a Discord webhook link. In Discord: channel settings, Integrations, Webhooks, Copy Webhook URL.' using errcode = '22023';
  end if;
  if v_base is not null and v_base !~ '^https?://[^\s/]+(:[0-9]+)?$' then v_base := null; end if;
  select p.webhook_id into v_hook from public.board_powerups p
  where p.board_id = p_board and p.kind = 'discord' and exists (select 1 from public.webhooks w where w.id = p.webhook_id);
  if v_hook is null and v_url is null then
    raise exception 'Paste the Discord webhook link first.' using errcode = '22023';
  end if;
  select code into v_code from public.boards where id = p_board;
  if v_hook is null then
    insert into public.webhooks (name, url, secret, events, board_ids, active, created_by, format, link_base)
    values ('Discord · ' || coalesce(v_code, 'board'), v_url, private.powerup_token(), p_events, array[p_board], true,
            (select auth.uid()), 'discord', v_base)
    returning id into v_hook;
  else
    update public.webhooks
      set url = coalesce(v_url, url), events = p_events, active = true, link_base = coalesce(v_base, link_base)
    where id = v_hook;
  end if;
  insert into public.board_powerups (board_id, kind, enabled, settings, webhook_id, updated_by)
  values (p_board, 'discord', true,
          jsonb_build_object('events', to_jsonb(p_events), 'hint', (select right(url, 4) from public.webhooks where id = v_hook)),
          v_hook, (select auth.uid()))
  on conflict (board_id, kind) do update
    set enabled = true, settings = excluded.settings, webhook_id = excluded.webhook_id,
        updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- Posts a test message to the board's Discord channel.
create function public.powerup_discord_test(p_board uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hook uuid; v_name text;
begin
  if not private.can_manage_board(p_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  select webhook_id into v_hook from public.board_powerups where board_id = p_board and kind = 'discord' and enabled;
  if v_hook is null then raise exception 'Connect Discord first.' using errcode = '22023'; end if;
  select name into v_name from public.boards where id = p_board;
  perform private.webhook_emit('test', p_board, null, jsonb_build_object('board', v_name), v_hook);
end;
$$;

-- What the Power-Ups panel shows beyond board_powerups: the calendar link
-- token (anyone on the board) and Discord's last result (board admins).
create function public.powerup_details(p_board uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cal text; v_discord jsonb;
begin
  if not private.can_read_board(p_board) then
    raise exception 'That board no longer exists.' using errcode = 'P0002';
  end if;
  select secret into v_cal from public.board_powerups where board_id = p_board and kind = 'calendar' and enabled;
  if private.can_manage_board(p_board) then
    select jsonb_build_object('last_status', w.last_status, 'last_at', w.last_at) into v_discord
    from public.board_powerups p join public.webhooks w on w.id = p.webhook_id
    where p.board_id = p_board and p.kind = 'discord';
  end if;
  return jsonb_build_object('calendar_token', v_cal, 'discord', v_discord);
end;
$$;

-- New calendar link (the old one stops working).
create function public.powerup_calendar_reset(p_board uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_manage_board(p_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  update public.board_powerups set secret = private.powerup_token(), updated_at = now()
  where board_id = p_board and kind = 'calendar';
end;
$$;

revoke all on function public.set_powerup(uuid, text, boolean, jsonb) from public, anon;
revoke all on function public.powerup_discord(uuid, text, text[], text) from public, anon;
revoke all on function public.powerup_discord_test(uuid) from public, anon;
revoke all on function public.powerup_details(uuid) from public, anon;
revoke all on function public.powerup_calendar_reset(uuid) from public, anon;
grant execute on function public.set_powerup(uuid, text, boolean, jsonb) to authenticated;
grant execute on function public.powerup_discord(uuid, text, text[], text) to authenticated;
grant execute on function public.powerup_discord_test(uuid) to authenticated;
grant execute on function public.powerup_details(uuid) to authenticated;
grant execute on function public.powerup_calendar_reset(uuid) to authenticated;

-- ---------------------------------------------------------------- youtube_stats
create table public.youtube_stats (
  card_id     uuid primary key references public.cards (id) on delete cascade,
  video_id    text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  views       bigint,
  likes       bigint,
  comments    bigint,
  fetched_at  timestamptz not null default now()
);
alter table public.youtube_stats enable row level security;
revoke all on public.youtube_stats from anon, authenticated;
grant select on public.youtube_stats to authenticated;
create policy youtube_stats_read on public.youtube_stats for select to authenticated
  using (exists (select 1 from public.cards c where c.id = card_id and private.can_read_board(c.board_id)));

-- ---------------------------------------------------------------- card_repeats
create table public.card_repeats (
  card_id     uuid primary key references public.cards (id) on delete cascade,
  board_id    uuid not null references public.boards (id) on delete cascade,
  every       text not null check (every in ('day', 'week', 'month')),
  weekdays    int[] not null default '{}' check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]),  -- 0 = Sunday
  month_day   int check (month_day between 1 and 31),
  at_hour     int not null default 9 check (at_hour between 0 and 23),
  tz          text not null default 'Asia/Kolkata',
  due_days    int check (due_days between 0 and 60),                                     -- copy is due N days after it is made
  next_at     timestamptz not null,
  last_at     timestamptz,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index card_repeats_board on public.card_repeats (board_id);
create index card_repeats_next on public.card_repeats (next_at);
alter table public.card_repeats enable row level security;
revoke all on public.card_repeats from anon, authenticated;
grant select on public.card_repeats to authenticated;
create policy card_repeats_read on public.card_repeats for select to authenticated using (private.can_read_board(board_id));

-- The next time after p_after, in the repeat's own time zone.
create function private.repeat_next(p_every text, p_weekdays int[], p_month_day int, p_hour int, p_tz text, p_after timestamptz)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare v_local timestamp := p_after at time zone p_tz; v_day date := (p_after at time zone p_tz)::date; v_c timestamp; v_m date; i int;
begin
  if p_every = 'day' then
    v_c := v_day + make_interval(hours => p_hour);
    if v_c <= v_local then v_c := v_c + interval '1 day'; end if;
    return v_c at time zone p_tz;
  elsif p_every = 'week' then
    for i in 0..7 loop
      v_c := (v_day + i) + make_interval(hours => p_hour);
      if v_c > v_local and extract(dow from v_c)::int = any (p_weekdays) then return v_c at time zone p_tz; end if;
    end loop;
  else
    for i in 0..2 loop
      v_m := (date_trunc('month', v_local) + make_interval(months => i))::date;
      v_c := (v_m + (least(p_month_day, extract(day from (v_m + interval '1 month' - interval '1 day'))::int) - 1))
             + make_interval(hours => p_hour);
      if v_c > v_local then return v_c at time zone p_tz; end if;
    end loop;
  end if;
  return null;
end;
$$;

create function public.set_card_repeat(p_card uuid, p_every text, p_weekdays int[], p_month_day int, p_hour int,
                                       p_due_days int, p_tz text default 'Asia/Kolkata') returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_card public.cards; v_tz text := 'Asia/Kolkata'; v_days int[]; v_next timestamptz;
begin
  select * into v_card from public.cards where id = p_card;
  if not found or not private.can_read_board(v_card.board_id) then
    raise exception 'That card no longer exists.' using errcode = 'P0002';
  end if;
  if not private.can_edit_board(v_card.board_id) then
    raise exception 'You cannot change cards on this board.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.board_powerups where board_id = v_card.board_id and kind = 'repeater' and enabled) then
    raise exception 'Switch on the Card repeater Power-Up first (Board menu, Power-Ups).' using errcode = '22023';
  end if;
  if p_every not in ('day', 'week', 'month') then raise exception 'Pick how often.' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_days from unnest(coalesce(p_weekdays, '{}')) x where x between 0 and 6;
  if p_every = 'week' and cardinality(v_days) = 0 then raise exception 'Pick at least one day of the week.' using errcode = '22023'; end if;
  if p_every = 'month' and (p_month_day is null or p_month_day not between 1 and 31) then
    raise exception 'Pick a day of the month.' using errcode = '22023';
  end if;
  if p_hour is null or p_hour not between 0 and 23 then raise exception 'Pick a time.' using errcode = '22023'; end if;
  if p_due_days is not null and p_due_days not between 0 and 60 then
    raise exception 'The due date can be up to 60 days after the copy is made.' using errcode = '22023';
  end if;
  if exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then v_tz := p_tz; end if;
  v_next := private.repeat_next(p_every, v_days, p_month_day, p_hour, v_tz, now());
  insert into public.card_repeats (card_id, board_id, every, weekdays, month_day, at_hour, tz, due_days, next_at, created_by)
  values (p_card, v_card.board_id, p_every, case when p_every = 'week' then v_days else '{}' end,
          case when p_every = 'month' then p_month_day end, p_hour, v_tz, p_due_days, v_next, (select auth.uid()))
  on conflict (card_id) do update
    set every = excluded.every, weekdays = excluded.weekdays, month_day = excluded.month_day, at_hour = excluded.at_hour,
        tz = excluded.tz, due_days = excluded.due_days, next_at = excluded.next_at, created_by = excluded.created_by;
  insert into public.activity (board_id, card_id, actor_id, action, data)
  values (v_card.board_id, p_card, (select auth.uid()), 'card.repeat_set', jsonb_build_object('every', p_every));
  return v_next;
end;
$$;

create function public.clear_card_repeat(p_card uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_board uuid;
begin
  select board_id into v_board from public.cards where id = p_card;
  if v_board is null or not private.can_edit_board(v_board) then
    raise exception 'You cannot change cards on this board.' using errcode = '42501';
  end if;
  delete from public.card_repeats where card_id = p_card;
  if found then
    insert into public.activity (board_id, card_id, actor_id, action, data)
    values (v_board, p_card, (select auth.uid()), 'card.repeat_off', '{}'::jsonb);
  end if;
end;
$$;
revoke all on function public.set_card_repeat(uuid, text, int[], int, int, int, text) from public, anon;
revoke all on function public.clear_card_repeat(uuid) from public, anon;
grant execute on function public.set_card_repeat(uuid, text, int[], int, int, int, text) to authenticated;
grant execute on function public.clear_card_repeat(uuid) to authenticated;

-- Every 15 minutes: make the copies that are due. A copy has the card's
-- title, description, script, labels, members and checklists (unticked),
-- and lands at the bottom of the card's list (or the board's first normal
-- list when that list is gone or is Ready/Done).
create function private.run_repeats() returns int
language plpgsql security definer set search_path = '' as $$
declare r public.card_repeats; v_src public.cards; v_list uuid; v_num int; v_pos double precision; v_new uuid; v_cl record; v_ncl uuid; n int := 0;
begin
  for r in select * from public.card_repeats where next_at <= now() order by next_at limit 200 for update skip locked loop
    update public.card_repeats
      set next_at = coalesce(private.repeat_next(r.every, r.weekdays, r.month_day, r.at_hour, r.tz, now()), now() + interval '1 day'),
          last_at = now()
    where card_id = r.card_id;
    continue when not exists (select 1 from public.board_powerups p where p.board_id = r.board_id and p.kind = 'repeater' and p.enabled);
    continue when exists (select 1 from public.boards b where b.id = r.board_id and b.archived_at is not null);
    select * into v_src from public.cards where id = r.card_id;
    continue when not found or v_src.archived_at is not null;
    select id into v_list from public.lists where id = v_src.list_id and archived_at is null and kind = 'normal';
    if v_list is null then
      select id into v_list from public.lists where board_id = r.board_id and archived_at is null and kind = 'normal' order by position limit 1;
    end if;
    continue when v_list is null;

    update public.boards set next_card_number = next_card_number + 1 where id = r.board_id returning next_card_number - 1 into v_num;
    select coalesce(max(position), 0) + 1024 into v_pos from public.cards where list_id = v_list and archived_at is null;
    insert into public.cards (board_id, list_id, number, position, title_a, title_b, title_c, title_chosen,
                              description, script, due_at, created_by)
    values (r.board_id, v_list, v_num, v_pos, v_src.title_a, v_src.title_b, v_src.title_c, coalesce(v_src.title_chosen, 'a'),
            v_src.description, v_src.script,
            case when r.due_days is not null then now() + make_interval(days => r.due_days) end, r.created_by)
    returning id into v_new;
    insert into public.card_labels (card_id, label_id) select v_new, label_id from public.card_labels where card_id = r.card_id;
    insert into public.card_members (card_id, user_id) select v_new, user_id from public.card_members where card_id = r.card_id;
    for v_cl in select * from public.checklists where card_id = r.card_id order by position loop
      insert into public.checklists (card_id, title, position, hide_checked) values (v_new, v_cl.title, v_cl.position, v_cl.hide_checked)
      returning id into v_ncl;
      insert into public.checklist_items (checklist_id, text, done, position, assignee_id)
      select v_ncl, text, false, position, assignee_id from public.checklist_items where checklist_id = v_cl.id;
    end loop;
    insert into public.activity (board_id, card_id, actor_id, action, data)
    values (r.board_id, v_new, null, 'card.repeat', jsonb_build_object('from_number', v_src.number));
    n := n + 1;
  end loop;
  return n;
end;
$$;

select cron.schedule('rohtrello-card-repeater', '*/15 * * * *', $job$select private.run_repeats()$job$);
