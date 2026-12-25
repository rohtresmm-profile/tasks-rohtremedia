-- Rohtrello · Phase 9: Dubbing page on each board (owner 2026-12-25)
--
-- A board's Dubbing page (board bar icon) dubs a published English YouTube
-- video into other languages with ElevenLabs. One row per video + language.
-- ElevenLabs fetches the video from its link, so Rohtrello stores only the
-- finished dubbed audio (R2, key in storage_key) and deletes it 15 days after
-- it is ready (expires_at), like card files.
--
-- Who: anyone who can edit the board and has AI dubbing switched on
-- (profiles.dub_access, Admin > People > Feature access; admins always).
-- The server checks dub_access; the rules below check board access.
-- Deleting a dub (or its board) queues its audio file for removal from R2.
-- When a dub is ready or fails, the person who started it gets a 🔔.

create table public.dubs (
  id          uuid primary key default gen_random_uuid(),
  board_id    uuid not null references public.boards (id) on delete cascade,
  card_id     uuid references public.cards (id) on delete set null,
  created_by  uuid references public.profiles (id) on delete set null,
  title       text not null check (char_length(title) between 1 and 200),
  source_url  text not null check (source_url ~ '^https://' and char_length(source_url) <= 500),
  target_lang text not null check (target_lang ~ '^[a-z]{2,3}(-[A-Za-z]{2,4})?$'),
  el_id       text check (el_id ~ '^[A-Za-z0-9]{6,64}$'),
  status      text not null default 'dubbing' check (status in ('dubbing', 'ready', 'failed')),
  error       text check (char_length(error) <= 500),
  duration_s  numeric check (duration_s >= 0),
  storage_key text,
  bytes       bigint check (bytes >= 0),
  watermark   boolean not null default false,
  created_at  timestamptz not null default now(),
  ready_at    timestamptz,
  expires_at  timestamptz
);
create index dubs_board_idx on public.dubs (board_id, created_at desc);
create index dubs_pending_idx on public.dubs (status) where status = 'dubbing';
create index dubs_expiry_idx on public.dubs (expires_at) where expires_at is not null;

alter table public.dubs enable row level security;
create policy dubs_read on public.dubs for select to authenticated using (private.can_read_board(board_id));
create policy dubs_insert on public.dubs for insert to authenticated
  with check (private.can_edit_board(board_id) and created_by = (select auth.uid()));
create policy dubs_update on public.dubs for update to authenticated
  using (private.can_edit_board(board_id)) with check (private.can_edit_board(board_id));
create policy dubs_delete on public.dubs for delete to authenticated using (private.can_edit_board(board_id));
grant select, insert, update, delete on public.dubs to authenticated;

-- A deleted dub's audio file is removed from R2 by the storage worker.
create function private.dub_file_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.storage_key is not null then
    insert into public.storage_deletions (key, reason) values (old.storage_key, 'dub deleted')
    on conflict (key) do nothing;
  end if;
  return old;
end $$;
create trigger dubs_file_gone after delete on public.dubs for each row execute function private.dub_file_gone();

-- Ready dubs expire 15 days later.
create function private.dub_expiry() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'ready' and old.status is distinct from 'ready' then
    new.ready_at := coalesce(new.ready_at, now());
    new.expires_at := new.ready_at + interval '15 days';
  end if;
  return new;
end $$;
create trigger dubs_expiry before update on public.dubs for each row execute function private.dub_expiry();

-- 🔔 for the person who started it, when it is ready or fails.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('card_member', 'comment', 'checklist_assign', 'board_member', 'due_soon', 'automation_failed', 'dub_ready', 'dub_failed'));

create function private.dub_notify() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null and new.status in ('ready', 'failed') and old.status = 'dubbing' then
    insert into public.notifications (user_id, board_id, card_id, kind, data, dedupe)
    values (new.created_by, new.board_id, new.card_id,
      case when new.status = 'ready' then 'dub_ready' else 'dub_failed' end,
      jsonb_build_object('title', new.title, 'lang', new.target_lang, 'error', new.error),
      'dub:' || new.id::text)
    on conflict (user_id, dedupe) do nothing;
  end if;
  return new;
end $$;
create trigger dubs_notify after update on public.dubs for each row execute function private.dub_notify();

-- Hourly: delete dubs 15 days after they were ready (their file is queued above).
create function private.run_dub_expiry() returns void language sql security definer set search_path = '' as $$
  delete from public.dubs where expires_at is not null and expires_at < now();
$$;
select cron.schedule('rohtrello-dub-expiry', '23 * * * *', $job$select private.run_dub_expiry()$job$);
