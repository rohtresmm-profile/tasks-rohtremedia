-- Rohtrello · Phase 7 · public API keys and signed webhooks
-- Spec: PROJECT_DEVELOPMENT.md section 6 (API, webhooks, IDs).
--
-- API keys
--   Made by an admin in Admin > Developers. Only a SHA-256 hash is stored; the
--   key is shown once. A key acts as the admin who made it (activity shows
--   that admin), so the usual database rules (Ready-to-publish gate, Done list
--   managers) still apply. Scope "read" or "write"; optionally limited to
--   some boards. 120 requests a minute per key (public.api_hit).
--
-- Webhooks
--   Card events are queued by a trigger on public.cards and sent by the
--   database itself (pg_net), so they work without anyone having the app open.
--   Every request is signed: header X-Rohtrello-Signature = "sha256=" + hex
--   HMAC-SHA256 of "<X-Rohtrello-Timestamp>.<raw body>" with the webhook's
--   secret. A failed delivery is retried after 1, 5 and 30 minutes (4 tries),
--   then marked failed; every try is in the delivery log (30 days).
--   pg_cron runs private.webhook_tick() every minute: collects results, sends
--   retries, emits card.expiring (3 days before the 15-day rule) and cleans up.
--
-- All new tables: row-level security on, no policies, no grants to anon or
-- authenticated. Only the server (secret key) reads and writes them, after
-- requireAdmin() or an API-key check.

create extension if not exists pg_net;

-- ---------------------------------------------------------------- API keys

create table public.api_keys (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 60),
  prefix        text not null,                                   -- first characters, shown in the list
  key_hash      text not null unique,                            -- sha256 hex of the full key
  scope         text not null default 'read' check (scope in ('read', 'write')),
  board_ids     uuid[],                                          -- null: every board
  owner_id      uuid not null references public.profiles (id) on delete cascade,  -- the admin the key acts as
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
alter table public.api_keys enable row level security;
revoke all on public.api_keys from anon, authenticated;

create table public.api_rate (
  key_id        uuid not null references public.api_keys (id) on delete cascade,
  window_start  timestamptz not null,
  hits          int not null default 0,
  primary key (key_id, window_start)
);
alter table public.api_rate enable row level security;
revoke all on public.api_rate from anon, authenticated;

create table public.api_idempotency (
  key_id      uuid not null references public.api_keys (id) on delete cascade,
  idem_key    text not null check (char_length(idem_key) between 1 and 200),
  status      int not null,
  body        jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (key_id, idem_key)
);
alter table public.api_idempotency enable row level security;
revoke all on public.api_idempotency from anon, authenticated;

-- Counts one request; returns false when the key is over its limit this minute.
create function public.api_hit(p_key uuid, p_limit int default 120) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_hits int; v_window timestamptz := date_trunc('minute', now());
begin
  insert into public.api_rate (key_id, window_start, hits) values (p_key, v_window, 1)
  on conflict (key_id, window_start) do update set hits = public.api_rate.hits + 1
  returning hits into v_hits;
  update public.api_keys set last_used_at = now()
  where id = p_key and (last_used_at is null or last_used_at < now() - interval '1 minute');
  return v_hits <= p_limit;
end;
$$;

-- ---------------------------------------------------------------- webhooks

create table public.webhooks (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 60),
  url           text not null check (url ~ '^https://[^\s/]+\.[^\s]+$' and char_length(url) <= 500),
  secret        text not null,                                   -- for HMAC signing; shown to the admin once
  events        text[] not null check (cardinality(events) > 0 and events <@ array[
                  'card.created', 'card.moved', 'card.ready_to_publish', 'card.completed',
                  'card.published', 'card.expiring', 'card.expired', 'card.deleted']::text[]),
  board_ids     uuid[],                                          -- null: every board
  active        boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  last_status   text,                                            -- 'ok' | 'failed' (last finished delivery)
  last_at       timestamptz
);
alter table public.webhooks enable row level security;
revoke all on public.webhooks from anon, authenticated;

create table public.webhook_deliveries (
  id             uuid primary key default gen_random_uuid(),
  webhook_id     uuid not null references public.webhooks (id) on delete cascade,
  event          text not null,
  board_id       uuid,                                           -- no foreign keys: the log outlives cards and boards
  card_id        uuid,
  payload        jsonb not null,
  status         text not null default 'pending' check (status in ('pending', 'sending', 'ok', 'failed')),
  attempts       int not null default 0,
  next_try_at    timestamptz not null default now(),
  sent_at        timestamptz,
  request_id     bigint,                                         -- pg_net request
  response_code  int,
  last_error     text,
  created_at     timestamptz not null default now(),
  finished_at    timestamptz
);
create index webhook_deliveries_hook on public.webhook_deliveries (webhook_id, created_at desc);
create index webhook_deliveries_open on public.webhook_deliveries (status, next_try_at) where status in ('pending', 'sending');
alter table public.webhook_deliveries enable row level security;
revoke all on public.webhook_deliveries from anon, authenticated;

-- card.expiring is sent once per expiry date.
create table public.webhook_marks (
  card_id  uuid not null references public.cards (id) on delete cascade,
  event    text not null,
  mark     text not null,
  primary key (card_id, event, mark)
);
alter table public.webhook_marks enable row level security;
revoke all on public.webhook_marks from anon, authenticated;

-- The card as webhooks describe it.
create function private.webhook_card_json(c public.cards) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id,
    'code', coalesce(b.code, '') || '-' || lpad(c.number::text, 3, '0'),
    'number', c.number,
    'title', private.chosen_title(c.title_a, c.title_b, c.title_c, c.title_chosen),
    'board', jsonb_build_object('id', c.board_id, 'code', b.code, 'name', b.name),
    'list', jsonb_build_object('id', c.list_id, 'name', l.name, 'kind', l.kind),
    'path', '/b/' || coalesce(b.code, '') || '?card=' || c.number,
    'due_at', c.due_at,
    'completed_at', c.completed_at,
    'expires_at', c.expires_at,
    'final_render_url', c.final_render_url,
    'published_url', c.published_url)
  from (select 1) one
  left join public.boards b on b.id = c.board_id
  left join public.lists l on l.id = c.list_id;
$$;

-- Sends one delivery now (pg_net sends it after the transaction commits).
create function private.webhook_send(p_delivery uuid) returns void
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
  v_body := jsonb_build_object('id', d.id, 'event', d.event, 'created_at', d.created_at, 'attempt', d.attempts + 1) || d.payload;
  v_ts := floor(extract(epoch from now()))::bigint::text;
  -- pg_net sends a jsonb body as body::text, so this is exactly the signed text.
  v_sig := encode(extensions.hmac(v_ts || '.' || v_body::text, h.secret, 'sha256'), 'hex');
  begin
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

-- A try failed: retry after 1, 5 or 30 minutes, or give up after 4 tries.
create function private.webhook_failed(p_delivery uuid, p_error text, p_code int) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.webhook_deliveries;
begin
  select * into d from public.webhook_deliveries where id = p_delivery;
  if not found then return; end if;
  if d.attempts >= 4 then
    update public.webhook_deliveries
      set status = 'failed', last_error = p_error, response_code = p_code, finished_at = now(), request_id = null
    where id = d.id;
    update public.webhooks set last_status = 'failed', last_at = now() where id = d.webhook_id;
  else
    update public.webhook_deliveries
      set status = 'pending', last_error = p_error, response_code = p_code, request_id = null,
          next_try_at = now() + case d.attempts when 1 then interval '1 minute' when 2 then interval '5 minutes' else interval '30 minutes' end
    where id = d.id;
  end if;
end;
$$;

-- Queues an event for every active webhook that wants it, and sends it.
create function private.webhook_emit(p_event text, p_board uuid, p_card uuid, p_payload jsonb, p_only uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare h record; v_id uuid; n int := 0;
begin
  for h in
    select w.id from public.webhooks w
    where w.active
      and (p_only is not null and w.id = p_only
           or p_only is null and p_event = any (w.events) and (w.board_ids is null or p_board = any (w.board_ids)))
  loop
    insert into public.webhook_deliveries (webhook_id, event, board_id, card_id, payload)
    values (h.id, p_event, p_board, p_card, p_payload) returning id into v_id;
    perform private.webhook_send(v_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Card events. Cheap when no webhook is switched on.
create function private.webhook_on_card() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_from public.lists; v_to public.lists; v_card jsonb;
begin
  if not exists (select 1 from public.webhooks where active) then return null; end if;

  if tg_op = 'DELETE' then
    if old.is_template then return null; end if;
    perform private.webhook_emit(
      case when old.expires_at is not null and old.expires_at <= now() then 'card.expired' else 'card.deleted' end,
      old.board_id, old.id,
      jsonb_build_object('card', private.webhook_card_json(old), 'data',
        jsonb_build_object('reason', coalesce(old.expiry_reason, ''))));
    return null;
  end if;

  if new.is_template then return null; end if;
  v_card := private.webhook_card_json(new);

  if tg_op = 'INSERT' then
    perform private.webhook_emit('card.created', new.board_id, new.id, jsonb_build_object('card', v_card, 'data', '{}'::jsonb));
    return null;
  end if;

  if old.list_id is distinct from new.list_id then
    select * into v_from from public.lists where id = old.list_id;
    select * into v_to from public.lists where id = new.list_id;
    perform private.webhook_emit('card.moved', new.board_id, new.id, jsonb_build_object('card', v_card, 'data', jsonb_build_object(
      'from_list', jsonb_build_object('id', old.list_id, 'name', v_from.name, 'kind', v_from.kind),
      'to_list', jsonb_build_object('id', new.list_id, 'name', v_to.name, 'kind', v_to.kind),
      'from_board_id', old.board_id)));
    if v_to.kind = 'ready' and v_from.kind is distinct from 'ready' then
      perform private.webhook_emit('card.ready_to_publish', new.board_id, new.id, jsonb_build_object('card', v_card, 'data', '{}'::jsonb));
    end if;
  end if;
  if old.completed_at is null and new.completed_at is not null then
    perform private.webhook_emit('card.completed', new.board_id, new.id, jsonb_build_object('card', v_card, 'data', '{}'::jsonb));
  end if;
  if new.published_url is not null and old.published_url is distinct from new.published_url then
    perform private.webhook_emit('card.published', new.board_id, new.id, jsonb_build_object('card', v_card, 'data', '{}'::jsonb));
  end if;
  return null;
end;
$$;

create trigger cards_webhooks after insert or update or delete on public.cards
  for each row execute function private.webhook_on_card();

-- Every minute: results, retries, card.expiring, clean-up.
create function private.webhook_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d record; c public.cards; v_sent int := 0; v_done int := 0;
begin
  -- 1. Results of sent requests.
  for d in
    select w.id, w.webhook_id, w.sent_at, r.status_code, r.timed_out, r.error_msg, (r.id is not null) as answered
    from public.webhook_deliveries w
    left join net._http_response r on r.id = w.request_id
    where w.status = 'sending'
  loop
    if d.answered then
      if coalesce(d.timed_out, false) = false and d.status_code between 200 and 299 then
        update public.webhook_deliveries
          set status = 'ok', response_code = d.status_code, last_error = null, finished_at = now(), request_id = null
        where id = d.id;
        update public.webhooks set last_status = 'ok', last_at = now() where id = d.webhook_id;
      else
        perform private.webhook_failed(d.id,
          coalesce(nullif(left(d.error_msg, 300), ''), case when d.timed_out then 'Timed out after 10 seconds.' else 'Answered HTTP ' || d.status_code end),
          d.status_code);
      end if;
      v_done := v_done + 1;
    elsif d.sent_at < now() - interval '2 minutes' then
      perform private.webhook_failed(d.id, 'No answer.', null);
      v_done := v_done + 1;
    end if;
  end loop;

  -- 2. Retries that are due.
  for d in
    select id from public.webhook_deliveries
    where status = 'pending' and next_try_at <= now()
    order by next_try_at limit 100
  loop
    perform private.webhook_send(d.id);
    v_sent := v_sent + 1;
  end loop;

  -- 3. card.expiring: once per expiry date, when 3 days or less are left.
  if exists (select 1 from public.webhooks where active and 'card.expiring' = any (events)) then
    for c in
      select x.* from public.cards x
      where x.expires_at is not null and x.expires_at > now() and x.expires_at <= now() + interval '3 days'
        and not x.is_template
        and not exists (select 1 from public.webhook_marks m where m.card_id = x.id and m.event = 'card.expiring' and m.mark = x.expires_at::text)
      limit 200
    loop
      insert into public.webhook_marks (card_id, event, mark) values (c.id, 'card.expiring', c.expires_at::text) on conflict do nothing;
      perform private.webhook_emit('card.expiring', c.board_id, c.id, jsonb_build_object(
        'card', private.webhook_card_json(c),
        'data', jsonb_build_object('expires_at', c.expires_at, 'reason', coalesce(c.expiry_reason, ''))));
    end loop;
  end if;

  -- 4. Clean-up.
  delete from public.webhook_deliveries where status in ('ok', 'failed') and created_at < now() - interval '30 days';
  delete from public.api_idempotency where created_at < now() - interval '24 hours';
  delete from public.api_rate where window_start < now() - interval '10 minutes';

  return jsonb_build_object('finished', v_done, 'sent', v_sent);
end;
$$;

select cron.schedule('rohtrello-webhooks', '* * * * *', $job$select private.webhook_tick()$job$);

-- Admin panel: a test event to one webhook, and "Try again" on a delivery.
create function public.webhook_test(p_hook uuid) returns int
language plpgsql security definer set search_path = '' as $$
begin
  return private.webhook_emit('ping', null, null,
    jsonb_build_object('data', jsonb_build_object('message', 'Test event from Rohtrello. Your webhook works.')), p_hook);
end;
$$;

create function public.webhook_retry(p_delivery uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.webhook_deliveries
    set status = 'pending', attempts = 0, next_try_at = now(), finished_at = null, request_id = null
  where id = p_delivery and status = 'failed';
  perform private.webhook_send(p_delivery);
end;
$$;

-- ---------------------------------------------------------------- API writes
-- Every write through the API runs here, as the admin who owns the key, so
-- the activity log, automations and the Ready-to-publish gate work as usual.

create function private.api_patch(p_card uuid, a jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_slot public.option_abc;
begin
  if a is null or a = '{}'::jsonb then return; end if;
  select coalesce(title_chosen, 'a') into v_slot from public.cards where id = p_card;
  update public.cards set
    title_a = case when a ? 'title_a' then nullif(btrim(a->>'title_a'), '')
                   when a ? 'title' and v_slot = 'a' then nullif(btrim(a->>'title'), '') else title_a end,
    title_b = case when a ? 'title_b' then nullif(btrim(a->>'title_b'), '')
                   when a ? 'title' and v_slot = 'b' then nullif(btrim(a->>'title'), '') else title_b end,
    title_c = case when a ? 'title_c' then nullif(btrim(a->>'title_c'), '')
                   when a ? 'title' and v_slot = 'c' then nullif(btrim(a->>'title'), '') else title_c end,
    title_chosen = case when a ? 'title_chosen' then (a->>'title_chosen')::public.option_abc else title_chosen end,
    thumbnail_chosen = case when a ? 'thumbnail_chosen' then (a->>'thumbnail_chosen')::public.option_abc else thumbnail_chosen end,
    description = case when a ? 'description' then a->>'description' else description end,
    due_at = case when a ? 'due_at' then (a->>'due_at')::timestamptz else due_at end,
    final_render_url = case when a ? 'final_render_url' then nullif(btrim(a->>'final_render_url'), '') else final_render_url end,
    published_url = case when a ? 'published_url' then nullif(btrim(a->>'published_url'), '') else published_url end,
    completed_at = case when a ? 'completed' then
                     case when (a->>'completed')::boolean then coalesce(completed_at, now()) else null end
                   else completed_at end
  where id = p_card and archived_at is null;
  if not found then raise exception 'That card no longer exists.' using errcode = 'P0002'; end if;
end;
$$;

create function private.api_place(p_list uuid, p_where text) returns double precision
language sql stable security definer set search_path = '' as $$
  select case when p_where = 'top' then coalesce(min(c.position), 1024) - 1024
              else coalesce(max(c.position), 0) + 1024 end
  from public.cards c where c.list_id = p_list and c.archived_at is null;
$$;

create function public.api_card(p_actor uuid, p_op text, p_card uuid, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.cards; v_list public.lists; v_done uuid; v_old text[]; v_file uuid; v_slot public.attach_slot;
begin
  if not exists (select 1 from public.profiles where id = p_actor and is_owner and suspended_at is null) then
    raise exception 'The admin who made this API key is no longer an active admin.' using errcode = '42501';
  end if;
  -- Act as that admin for this transaction: auth.uid() reads these settings.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_actor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  p_args := coalesce(p_args, '{}'::jsonb);

  if p_op = 'create' then
    select * into v from public.create_card((p_args->>'list_id')::uuid, coalesce(p_args->>'title', ''));
    perform private.api_patch(v.id, p_args - 'list_id' - 'title');
    return jsonb_build_object('id', v.id);
  end if;

  select * into v from public.cards where id = p_card and archived_at is null and not is_template;
  if not found then raise exception 'That card no longer exists.' using errcode = 'P0002'; end if;

  if p_op = 'patch' then
    perform private.api_patch(p_card, p_args);

  elsif p_op = 'move' then
    select * into v_list from public.lists where id = (p_args->>'list_id')::uuid and archived_at is null;
    if not found then raise exception 'That list no longer exists.' using errcode = 'P0002'; end if;
    if v_list.board_id <> v.board_id then
      raise exception 'The API moves cards within their board only.' using errcode = '22023';
    end if;
    perform public.move_card(p_card, v_list.id,
      case when jsonb_typeof(p_args->'position') = 'number' then (p_args->>'position')::double precision
           else private.api_place(v_list.id, coalesce(p_args->>'position', 'bottom')) end);

  elsif p_op = 'published' then
    update public.cards set published_url = btrim(p_args->>'youtube_url') where id = p_card;
    select l.id into v_done from public.lists l where l.board_id = v.board_id and l.kind = 'done' and l.archived_at is null
      order by l.position limit 1;
    if v_done is not null and v_done <> v.list_id then
      perform public.move_card(p_card, v_done, private.api_place(v_done, 'top'));
    elsif v_done is null then
      update public.cards set completed_at = coalesce(completed_at, now()) where id = p_card;
    end if;

  elsif p_op = 'file' then
    v_slot := (p_args->>'slot')::public.attach_slot;
    if v_slot in ('thumb_a', 'thumb_b', 'thumb_c') then
      with old as (
        update public.attachments set deleted_at = now(), delete_reason = 'replaced', is_current = false
        where card_id = p_card and slot = v_slot and is_current and deleted_at is null
        returning storage_key)
      select coalesce(array_agg(storage_key), '{}') into v_old from old;
    end if;
    insert into public.attachments (card_id, slot, storage_key, file_name, mime, bytes, width, height, duration_s, uploaded_by)
    values (p_card, v_slot, p_args->>'key', p_args->>'name', p_args->>'mime', (p_args->>'bytes')::bigint,
            nullif(p_args->>'width', '')::int, nullif(p_args->>'height', '')::int, nullif(p_args->>'duration', '')::numeric, p_actor)
    returning id into v_file;
    return jsonb_build_object('id', p_card, 'file_id', v_file, 'replaced_keys', to_jsonb(coalesce(v_old, '{}')));

  else
    raise exception 'Unknown operation.' using errcode = '22023';
  end if;
  return jsonb_build_object('id', p_card);
end;
$$;

-- Only the server (secret key) may call these.
revoke all on function public.api_hit(uuid, int) from public, anon, authenticated;
revoke all on function public.api_card(uuid, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.webhook_test(uuid) from public, anon, authenticated;
revoke all on function public.webhook_retry(uuid) from public, anon, authenticated;
grant execute on function public.api_hit(uuid, int) to service_role;
grant execute on function public.api_card(uuid, text, uuid, jsonb) to service_role;
grant execute on function public.webhook_test(uuid) to service_role;
grant execute on function public.webhook_retry(uuid) to service_role;
