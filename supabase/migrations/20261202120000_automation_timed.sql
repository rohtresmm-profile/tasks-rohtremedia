-- Rohtrello · Automation: Scheduled and Due date rules (2026-12-02)
--
-- Two more trigger types for automation_rules, run by a timer (pg_cron,
-- every 15 minutes), in India time (Asia/Kolkata):
--
--   schedule  every day / on chosen weekdays / on a day of the month, at an
--             hour. Actions run on every open card in a chosen list, and the
--             action "create_card" adds a new card to a list.
--             trigger = {type: 'schedule', every: 'day'|'week'|'month',
--                        days: [1..7] (Mon = 1, weekly), day: 1..28 (monthly),
--                        hour: 0..23, list: uuid (cards to act on, optional
--                        when the only action is create_card)}
--   due       N hours or days before or after a card's due date.
--             trigger = {type: 'due', amount: 0..365, unit: 'hours'|'days',
--                        when: 'before'|'after', list: uuid (optional filter),
--                        open_only: true|false (skip cards marked complete)}
--
-- Each run is recorded in automation_runs, so a schedule runs once per slot
-- and a due date rule once per card per due date (moving the due date lets
-- it run again). Managers can also press "Run now" on a scheduled rule.
-- Errors are handled like other rules: kept on the rule, maker notified.

alter table public.automation_rules drop constraint automation_rules_trigger_type;
alter table public.automation_rules add constraint automation_rules_trigger_type check (trigger ->> 'type' in (
  'card_added_board', 'card_added_list', 'card_moved_into', 'card_moved_out', 'card_archived', 'card_unarchived',
  'card_complete', 'card_incomplete', 'label_added', 'label_removed', 'member_added', 'member_removed',
  'due_set', 'due_removed', 'item_checked', 'checklist_done', 'comment_added', 'link_added', 'field_set',
  'schedule', 'due'));

create table public.automation_runs (
  rule_id uuid not null references public.automation_rules (id) on delete cascade,
  key     text not null,
  ran_at  timestamptz not null default now(),
  primary key (rule_id, key)
);
alter table public.automation_runs enable row level security;   -- no policies: only the timer uses it
revoke all on public.automation_runs from anon, authenticated;

-- ---------------------------------------------------------------- checks on save (adds schedule, due and create_card)
create or replace function private.check_rule() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  v_to public.lists;
  v_id text;
  v_type text := new.trigger ->> 'type';
  v_timed boolean := (new.trigger ->> 'type') in ('schedule', 'due');
  v_card_actions int := 0;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid()); new.run_count := 0; new.last_run_at := null; new.last_error := null; new.created_at := now();
  else
    new.created_by := old.created_by; new.created_at := old.created_at; new.run_count := old.run_count; new.last_run_at := old.last_run_at;
    new.updated_at := now();
    if new.trigger is distinct from old.trigger or new.actions is distinct from old.actions then new.last_error := null; end if;
  end if;

  v_id := new.trigger ->> 'list';
  if v_type in ('card_added_list', 'card_moved_into', 'card_moved_out') and v_id is null then
    raise exception 'Pick a list on this board for the trigger.' using errcode = '22023';
  end if;
  if v_id is not null and not exists (select 1 from public.lists where id = v_id::uuid and board_id = new.board_id) then
    raise exception 'Pick a list on this board.' using errcode = '22023';
  end if;
  v_id := new.trigger ->> 'label';
  if v_id is not null and not exists (select 1 from public.board_labels where id = v_id::uuid and board_id = new.board_id) then
    raise exception 'That label is not on this board.' using errcode = '22023';
  end if;
  v_id := new.trigger ->> 'field';
  if v_id is not null and not exists (select 1 from public.custom_fields where id = v_id::uuid and board_id = new.board_id) then
    raise exception 'That field is not on this board.' using errcode = '22023';
  end if;

  if v_type = 'schedule' then
    if coalesce(new.trigger ->> 'every', '') not in ('day', 'week', 'month') then raise exception 'Pick how often.' using errcode = '22023'; end if;
    if (new.trigger ->> 'hour') is null or (new.trigger ->> 'hour')::int not between 0 and 23 then raise exception 'Pick the hour.' using errcode = '22023'; end if;
    if new.trigger ->> 'every' = 'week' and (jsonb_typeof(new.trigger -> 'days') <> 'array' or jsonb_array_length(new.trigger -> 'days') = 0
       or exists (select 1 from jsonb_array_elements_text(new.trigger -> 'days') d where d !~ '^[1-7]$')) then
      raise exception 'Pick at least one weekday.' using errcode = '22023';
    end if;
    if new.trigger ->> 'every' = 'month' and ((new.trigger ->> 'day') is null or (new.trigger ->> 'day')::int not between 1 and 28) then
      raise exception 'Pick a day of the month from 1 to 28.' using errcode = '22023';
    end if;
  elsif v_type = 'due' then
    if (new.trigger ->> 'amount') is null or (new.trigger ->> 'amount')::int not between 0 and 365 then raise exception 'Pick 0 to 365.' using errcode = '22023'; end if;
    if coalesce(new.trigger ->> 'unit', '') not in ('hours', 'days') or coalesce(new.trigger ->> 'when', '') not in ('before', 'after') then
      raise exception 'Pick hours or days, before or after.' using errcode = '22023';
    end if;
  end if;

  for a in select * from jsonb_array_elements(new.actions) loop
    if a ->> 'type' <> 'create_card' then v_card_actions := v_card_actions + 1; end if;
    case a ->> 'type'
      when 'move', 'copy', 'create_card' then
        select * into v_to from public.lists where id = (a ->> 'list')::uuid and archived_at is null;
        if not found then raise exception 'Pick a list.' using errcode = '22023'; end if;
        if (select auth.uid()) is not null and not private.can_edit_board(v_to.board_id) then
          raise exception 'You cannot add cards to that board.' using errcode = '42501';
        end if;
        if a ->> 'type' = 'create_card' then
          if v_type <> 'schedule' then raise exception 'Only scheduled rules can create cards.' using errcode = '22023'; end if;
          if char_length(btrim(coalesce(a ->> 'text', ''))) not between 1 and 100 or (a ->> 'text') ~ '[<>]' then
            raise exception 'A card title has 1 to 100 characters and no < or >.' using errcode = '22023';
          end if;
        else
          if v_to.id::text = new.trigger ->> 'list' and v_type in ('card_added_list', 'card_moved_into') then
            raise exception 'A rule cannot move or copy a card into the list it watches.' using errcode = '22023';
          end if;
          if coalesce(a ->> 'place', 'top') not in ('top', 'bottom') then raise exception 'Pick top or bottom.' using errcode = '22023'; end if;
        end if;
      when 'add_label', 'remove_label' then
        if not exists (select 1 from public.board_labels where id = (a ->> 'label')::uuid and board_id = new.board_id) then
          raise exception 'Pick a label on this board.' using errcode = '22023';
        end if;
      when 'add_member', 'remove_member' then
        if a ->> 'member' <> 'maker' and not private.can_be_on_board(new.board_id, (a ->> 'member')::uuid) then
          raise exception 'Pick a person on this board.' using errcode = '22023';
        end if;
      when 'set_due' then
        if (a ->> 'days') is null or (a ->> 'days')::int not between 0 and 365 then raise exception 'Pick 0 to 365 days.' using errcode = '22023'; end if;
      when 'comment' then
        if char_length(btrim(coalesce(a ->> 'text', ''))) not between 1 and 1000 then raise exception 'Write the comment (up to 1000 characters).' using errcode = '22023'; end if;
      when 'archive', 'complete', 'incomplete', 'remove_due' then null;
      else raise exception 'Unknown action.' using errcode = '22023';
    end case;
  end loop;
  if v_type = 'schedule' and v_card_actions > 0 and new.trigger ->> 'list' is null then
    raise exception 'Pick the list whose cards the scheduled actions change.' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- run one timed rule (scheduled: every card in its list; due: one card)
create function private.run_timed(r public.automation_rules, p_card uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  a     jsonb;
  c     record;
  v_to  public.lists;
  v_num int;
  v_pos double precision;
  v_new uuid;
  v_n   int := 0;
begin
  if r.created_by is null then raise exception 'The person who made this rule no longer exists.'; end if;
  -- card actions
  if p_card is not null then
    for a in select * from jsonb_array_elements(r.actions) loop
      perform private.rule_action(r, a, p_card);
    end loop;
    return 1;
  end if;
  if r.trigger ->> 'list' is not null then
    for c in select id from public.cards where list_id = (r.trigger ->> 'list')::uuid and archived_at is null order by position loop
      for a in select * from jsonb_array_elements(r.actions) where value ->> 'type' <> 'create_card' loop
        perform private.rule_action(r, a, c.id);
      end loop;
      v_n := v_n + 1;
    end loop;
  end if;
  -- create a card
  for a in select * from jsonb_array_elements(r.actions) where value ->> 'type' = 'create_card' loop
    select * into v_to from public.lists where id = (a ->> 'list')::uuid and archived_at is null;
    if not found then raise exception 'The list for new cards was archived or deleted.'; end if;
    if not private.user_can_edit_board(v_to.board_id, r.created_by) then raise exception 'The person who made this rule can no longer add cards there.'; end if;
    update public.boards set next_card_number = next_card_number + 1 where id = v_to.board_id returning next_card_number - 1 into v_num;
    select coalesce(max(position), 0) + 1024 into v_pos from public.cards where list_id = v_to.id and archived_at is null;
    insert into public.cards (board_id, list_id, number, position, title_a, title_chosen, created_by)
    values (v_to.board_id, v_to.id, v_num, v_pos, btrim(a ->> 'text'), 'a', r.created_by) returning id into v_new;
    insert into public.activity (board_id, card_id, actor_id, action, data)
    values (v_to.board_id, v_new, null, 'card.automation', jsonb_build_object('rule', r.id, 'do', 'create_card', 'to', v_to.name));
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function private.run_timed(public.automation_rules, uuid) from public;

create function private.timed_failed(r public.automation_rules, p_card uuid, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.automation_rules set last_run_at = now(), last_error = left(p_error, 200) where id = r.id;
  insert into public.notifications (user_id, board_id, card_id, kind, data)
  select r.created_by, r.board_id, p_card, 'automation_failed',
         coalesce(case when p_card is not null then private.card_label(p_card) end, jsonb_build_object('code', (select code from public.boards where id = r.board_id),
                  'board', (select name from public.boards where id = r.board_id), 'title', 'Scheduled rule'))
         || jsonb_build_object('error', left(p_error, 200))
  where r.created_by is not null;
end;
$$;
revoke all on function private.timed_failed(public.automation_rules, uuid, text) from public;

-- ---------------------------------------------------------------- the timer (every 15 minutes)
create function private.run_timed_rules() returns void language plpgsql security definer set search_path = '' as $$
declare
  r      public.automation_rules;
  c      record;
  v_now  timestamp := now() at time zone 'Asia/Kolkata';
  v_key  text;
  v_off  interval;
begin
  -- scheduled
  for r in select * from public.automation_rules where enabled and trigger ->> 'type' = 'schedule' loop
    if extract(hour from v_now)::int <> (r.trigger ->> 'hour')::int then continue; end if;
    if r.trigger ->> 'every' = 'week'
       and not (r.trigger -> 'days') @> to_jsonb(extract(isodow from v_now)::int) then continue; end if;
    if r.trigger ->> 'every' = 'month' and extract(day from v_now)::int <> (r.trigger ->> 'day')::int then continue; end if;
    v_key := 'slot:' || to_char(v_now, 'YYYY-MM-DD');
    insert into public.automation_runs (rule_id, key) values (r.id, v_key) on conflict do nothing;
    if not found then continue; end if;
    begin
      perform private.run_timed(r);
      update public.automation_rules set run_count = run_count + 1, last_run_at = now(), last_error = null where id = r.id;
    exception when others then
      perform private.timed_failed(r, null, sqlerrm);
    end;
  end loop;

  -- due date
  for r in select * from public.automation_rules where enabled and trigger ->> 'type' = 'due' loop
    v_off := case when r.trigger ->> 'unit' = 'hours' then make_interval(hours => (r.trigger ->> 'amount')::int)
                  else make_interval(days => (r.trigger ->> 'amount')::int) end;
    if r.trigger ->> 'when' = 'before' then v_off := -v_off; end if;
    for c in
      select id, due_at from public.cards
      where board_id = r.board_id and archived_at is null and due_at is not null
        and due_at + v_off <= now() and due_at + v_off > now() - interval '1 day'   -- the moment has come, within the last day
        and (r.trigger ->> 'list' is null or list_id = (r.trigger ->> 'list')::uuid)
        and (coalesce((r.trigger ->> 'open_only')::boolean, true) = false or completed_at is null)
    loop
      v_key := 'due:' || c.id || ':' || extract(epoch from c.due_at)::bigint;
      insert into public.automation_runs (rule_id, key) values (r.id, v_key) on conflict do nothing;
      if not found then continue; end if;
      begin
        perform private.run_timed(r, c.id);
        update public.automation_rules set run_count = run_count + 1, last_run_at = now(), last_error = null where id = r.id;
      exception when others then
        perform private.timed_failed(r, c.id, sqlerrm);
      end;
    end loop;
  end loop;

  delete from public.automation_runs where ran_at < now() - interval '120 days';
end;
$$;
revoke all on function private.run_timed_rules() from public;
select cron.schedule('rohtrello-timed-rules', '*/15 * * * *', $job$select private.run_timed_rules()$job$);

-- ---------------------------------------------------------------- Run now (managers): a scheduled rule, right away
create function public.run_rule_now(p_rule uuid) returns int language plpgsql security definer set search_path = '' as $$
declare r public.automation_rules; v_n int;
begin
  select * into r from public.automation_rules where id = p_rule;
  if not found or not private.can_manage_board(r.board_id) then raise exception 'Only managers and admins can run rules.' using errcode = '42501'; end if;
  if r.trigger ->> 'type' <> 'schedule' then raise exception 'Only scheduled rules can be run by hand.' using errcode = '22023'; end if;
  begin
    v_n := private.run_timed(r);
  exception when others then
    perform private.timed_failed(r, null, sqlerrm);
    return -1;   -- the reason is kept on the rule (last_error)
  end;
  update public.automation_rules set run_count = run_count + 1, last_run_at = now(), last_error = null where id = r.id;
  return v_n;
end;
$$;
revoke all on function public.run_rule_now(uuid) from public, anon;
grant execute on function public.run_rule_now(uuid) to authenticated;
