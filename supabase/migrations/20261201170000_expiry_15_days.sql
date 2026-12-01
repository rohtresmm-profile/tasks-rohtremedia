-- Rohtrello · Phase 6 (core): the 15-day rule (owner decision 2026-12-01)
--
-- A card's 15-day clock starts when it is ticked complete, enters a Done
-- list, or is archived, whichever comes first (cards.done_at, expires_at;
-- cards.expiry_reason says which). Unticking, leaving Done and restoring
-- (when nothing else applies) stops the clock. Managers can Keep a card for
-- 15 more days, at most twice (cards.keep_count). An archived LIST is deleted
-- 15 days after archiving, with every card still in it.
-- The database runs the clean-up itself every hour (pg_cron), so it works
-- whether or not anyone has the app open. Deleting a card removes all its rows
-- (cascade). Its stored files' keys are queued in storage_deletions so the R2
-- objects are removed too (the Phase 5 worker empties the queue; an R2
-- lifecycle rule is the safety net). A line "ABC-012 was deleted by the
-- 15-day rule" stays in the board's log.
-- This replaces "boards and lists are never auto-deleted" and "the clock
-- starts in the Done list only" in PROJECT_DEVELOPMENT.md section 5.

-- ---------------------------------------------------------------- 1. which event started the clock
alter table public.cards add column expiry_reason text check (expiry_reason in ('complete', 'done', 'archived'));

-- ---------------------------------------------------------------- 2. queue of stored files to remove from R2
create table public.storage_deletions (
  key       text primary key,
  reason    text not null,
  queued_at timestamptz not null default now()
);
alter table public.storage_deletions enable row level security;   -- no policies: only the server (service role) and the clean-up read it
revoke all on public.storage_deletions from anon, authenticated;

-- ---------------------------------------------------------------- 3. the clock on each card
create function private.card_timer() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_done boolean; v_reason text; v_start timestamptz;
begin
  select l.kind = 'done' into v_done from public.lists l where l.id = new.list_id;
  v_reason := case
    when new.archived_at is not null then 'archived'
    when new.completed_at is not null then 'complete'
    when coalesce(v_done, false) then 'done'
  end;
  if v_reason is null then
    new.done_at := null; new.expires_at := null; new.keep_count := 0; new.expiry_reason := null;
  elsif new.done_at is null then
    v_start := least(coalesce(new.completed_at, now()), coalesce(new.archived_at, now()), now());
    new.done_at := v_start;
    new.expires_at := v_start + interval '15 days';
    new.expiry_reason := v_reason;
  else
    new.expiry_reason := v_reason;   -- the clock keeps running from its first start
  end if;
  return new;
end;
$$;
create trigger cards_timer before insert or update on public.cards for each row execute function private.card_timer();

-- A list that becomes (or stops being) the Done list re-checks its cards.
create function private.list_kind_timer() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.cards set list_id = list_id where list_id = new.id;
  return null;
end;
$$;
create trigger lists_kind_timer after update of kind on public.lists for each row
  when (old.kind is distinct from new.kind) execute function private.list_kind_timer();

-- Cards that are already complete, done or archived start their clock now (from when that happened).
update public.cards set done_at = done_at;

-- ---------------------------------------------------------------- 4. Keep: 15 more days, at most twice (managers)
create function public.keep_card(p_card uuid) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v public.cards; v_until timestamptz;
begin
  select * into v from public.cards where id = p_card;
  if not found or not private.can_manage_board(v.board_id) then
    raise exception 'Only managers can keep a card longer.' using errcode = '42501';
  end if;
  if v.expires_at is null then raise exception 'This card has no deletion date.' using errcode = '22023'; end if;
  if v.keep_count >= 2 then raise exception 'This card was already kept twice.' using errcode = '22023'; end if;
  update public.cards set expires_at = expires_at + interval '15 days', keep_count = keep_count + 1
  where id = p_card returning expires_at into v_until;
  insert into public.activity (board_id, card_id, actor_id, action, data)
  values (v.board_id, p_card, (select auth.uid()), 'card.keep', jsonb_build_object('until', v_until::text));
  return v_until;
end;
$$;
revoke all on function public.keep_card(uuid) from public, anon;
grant execute on function public.keep_card(uuid) to authenticated;

-- ---------------------------------------------------------------- 5. the clean-up
create function private.run_expiry() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_cards int := 0; v_lists int := 0; r record;
begin
  -- Lists archived 15 or more days ago, with every card still in them.
  for r in select l.id, l.board_id, l.name from public.lists l where l.archived_at is not null and l.archived_at <= now() - interval '15 days' loop
    insert into public.storage_deletions (key, reason)
      select a.storage_key, 'list expired' from public.attachments a join public.cards c on c.id = a.card_id where c.list_id = r.id
      on conflict (key) do nothing;
    with gone as (delete from public.cards where list_id = r.id returning 1) select v_cards + count(*) into v_cards from gone;
    delete from public.lists where id = r.id;
    insert into public.activity (board_id, actor_id, action, data) values (r.board_id, null, 'list.expired', jsonb_build_object('list', r.name));
    v_lists := v_lists + 1;
  end loop;
  -- Cards whose 15 days (plus any Keep) are over.
  for r in select c.id, c.board_id, c.number, c.expiry_reason, b.code from public.cards c join public.boards b on b.id = c.board_id
           where c.expires_at is not null and c.expires_at <= now() loop
    insert into public.storage_deletions (key, reason)
      select a.storage_key, 'card expired' from public.attachments a where a.card_id = r.id
      on conflict (key) do nothing;
    delete from public.cards where id = r.id;
    insert into public.activity (board_id, actor_id, action, data)
    values (r.board_id, null, 'card.expired', jsonb_build_object('code', r.code || '-' || lpad(r.number::text, 3, '0'), 'reason', coalesce(r.expiry_reason, '')));
    v_cards := v_cards + 1;
  end loop;
  return jsonb_build_object('cards', v_cards, 'lists', v_lists);
end;
$$;
revoke all on function private.run_expiry() from public;

-- ---------------------------------------------------------------- 6. run it every hour (minute 7)
create extension if not exists pg_cron;
select cron.schedule('rohtrello-15-day-rule', '7 * * * *', $job$select private.run_expiry()$job$);
