-- Rohtrello · Automation rules and the notification centre (2026-12-02)
--
-- A  automation_rules: board rules in the style "when a card is added to /
--    moved into list X by anyone / by me, move / copy the card to the top /
--    bottom of list Y (on this or another board)". Board managers and admins
--    make them; everyone on the board can read them.
--    The database runs them (trigger on cards), so a rule fires however the
--    card got there: drag, Move menu, quick edit, another rule. Rules can
--    chain, up to a fixed depth, so two rules pointing at each other stop.
--    A rule that cannot run (target list archived, its maker lost access to
--    the target board, the Ready gate refuses) is skipped, never blocks the
--    person's own move; the reason is kept on the rule and its maker is
--    notified.
-- B  notifications: one row per person per event. Made by triggers:
--      - you were added to a card
--      - a comment on a card you are on
--      - a checklist item was assigned to you
--      - you were added to a board
--      - a card you are on is due within 24 hours (hourly job)
--      - one of your automation rules could not run
--    People read, mark read and delete only their own. Read notifications
--    older than 60 days are removed by the hourly job.

-- ---------------------------------------------------------------- helper: can this person (not the caller) edit a board?
create function private.user_can_edit_board(p_board uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.is_owner and p.suspended_at is null)
      or exists (select 1 from public.board_members m join public.profiles p on p.id = m.user_id
                 where m.board_id = p_board and m.user_id = p_user and m.role in ('manager', 'editor') and p.suspended_at is null);
$$;
revoke all on function private.user_can_edit_board(uuid, uuid) from public;

create function private.card_label(p_card uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', b.code, 'number', c.number,
                            'title', private.chosen_title(c.title_a, c.title_b, c.title_c, c.title_chosen), 'board', b.name)
  from public.cards c join public.boards b on b.id = c.board_id where c.id = p_card;
$$;
revoke all on function private.card_label(uuid) from public;

-- ================================================================ B. notifications (A uses it for failures)
create table public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  board_id   uuid references public.boards (id) on delete cascade,
  card_id    uuid references public.cards (id) on delete cascade,
  kind       text not null check (kind in ('card_member', 'comment', 'checklist_assign', 'board_member', 'due_soon', 'automation_failed')),
  data       jsonb not null default '{}'::jsonb,
  dedupe     text,
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "read own notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "mark own notifications" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own notifications" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create function private.notify(p_user uuid, p_kind text, p_board uuid, p_card uuid, p_data jsonb, p_dedupe text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user = (select auth.uid()) then return; end if;   -- never about your own action
  insert into public.notifications (user_id, actor_id, board_id, card_id, kind, data, dedupe)
  values (p_user, (select auth.uid()), p_board, p_card, p_kind, coalesce(p_data, '{}'::jsonb), p_dedupe)
  on conflict (user_id, dedupe) do nothing;
end;
$$;
revoke all on function private.notify(uuid, text, uuid, uuid, jsonb, text) from public;

-- added to a card
create function private.notify_card_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.user_id, 'card_member', (select board_id from public.cards where id = new.card_id), new.card_id, private.card_label(new.card_id));
  return null;
end;
$$;
create trigger card_members_notify after insert on public.card_members for each row execute function private.notify_card_member();

-- a comment on a card you are on
create function private.notify_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_board uuid; v_data jsonb; m record;
begin
  select board_id into v_board from public.cards where id = new.card_id;
  v_data := private.card_label(new.card_id) || jsonb_build_object('excerpt', left(regexp_replace(new.body, '\s+', ' ', 'g'), 140));
  for m in select user_id from public.card_members where card_id = new.card_id and user_id is distinct from new.author_id loop
    perform private.notify(m.user_id, 'comment', v_board, new.card_id, v_data);
  end loop;
  return null;
end;
$$;
create trigger comments_notify after insert on public.comments for each row execute function private.notify_comment();

-- a checklist item assigned to you
create function private.notify_checklist_assign() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid;
begin
  if new.assignee_id is null or (tg_op = 'UPDATE' and new.assignee_id is not distinct from old.assignee_id) then return null; end if;
  v_card := private.checklist_card(new.checklist_id);
  perform private.notify(new.assignee_id, 'checklist_assign', (select board_id from public.cards where id = v_card), v_card,
                         private.card_label(v_card) || jsonb_build_object('item', left(new.text, 140)));
  return null;
end;
$$;
create trigger checklist_items_notify after insert or update of assignee_id on public.checklist_items for each row execute function private.notify_checklist_assign();

-- added to a board
create function private.notify_board_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.user_id, 'board_member', new.board_id, null,
                         (select jsonb_build_object('code', b.code, 'board', b.name, 'role', new.role) from public.boards b where b.id = new.board_id));
  return null;
end;
$$;
create trigger board_members_notify after insert on public.board_members for each row execute function private.notify_board_member();

-- due within 24 hours (hourly), and the clean-up of old read notifications
create function private.notify_due_soon() returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select c.id, c.board_id, c.due_at, m.user_id
    from public.cards c join public.card_members m on m.card_id = c.id
    where c.archived_at is null and c.done_at is null and c.due_at > now() and c.due_at <= now() + interval '24 hours'
  loop
    insert into public.notifications (user_id, board_id, card_id, kind, data, dedupe)
    values (r.user_id, r.board_id, r.id, 'due_soon', private.card_label(r.id) || jsonb_build_object('due', r.due_at),
            'due:' || r.id || ':' || extract(epoch from r.due_at)::bigint)
    on conflict (user_id, dedupe) do nothing;
  end loop;
  delete from public.notifications where read_at is not null and read_at < now() - interval '60 days';
end;
$$;
revoke all on function private.notify_due_soon() from public;
select cron.schedule('rohtrello-due-soon', '17 * * * *', $job$select private.notify_due_soon()$job$);

alter publication supabase_realtime add table public.notifications;

-- ================================================================ A. automation rules
create table public.automation_rules (
  id            uuid primary key default gen_random_uuid(),
  board_id      uuid not null references public.boards (id) on delete cascade,
  trigger_kind  text not null check (trigger_kind in ('added', 'moved_into')),   -- added = made in the list or moved into it
  trigger_list  uuid not null references public.lists (id) on delete cascade,
  trigger_by    text not null default 'anyone' check (trigger_by in ('anyone', 'me')),
  action_kind   text not null check (action_kind in ('move', 'copy')),
  action_list   uuid not null references public.lists (id) on delete cascade,
  action_place  text not null default 'top' check (action_place in ('top', 'bottom')),
  enabled       boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  run_count     int not null default 0,
  last_run_at   timestamptz,
  last_error    text,
  check (trigger_list <> action_list)
);
create index automation_rules_board_idx on public.automation_rules (board_id, created_at);
create index automation_rules_trigger_idx on public.automation_rules (trigger_list) where enabled;
alter table public.automation_rules enable row level security;
revoke all on public.automation_rules from anon;
grant select, insert, update, delete on public.automation_rules to authenticated;
create policy "board people read rules" on public.automation_rules for select to authenticated using (private.can_read_board(board_id));
create policy "managers add rules" on public.automation_rules for insert to authenticated with check (private.can_manage_board(board_id));
create policy "managers change rules" on public.automation_rules for update to authenticated using (private.can_manage_board(board_id)) with check (private.can_manage_board(board_id));
create policy "managers delete rules" on public.automation_rules for delete to authenticated using (private.can_manage_board(board_id));

-- checks on save: the trigger list is on this board, the target list is one the saver can edit
create function private.check_rule() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_to public.lists;
begin
  if pg_trigger_depth() > 1 then return new; end if;   -- the rule runner updating its own counters
  -- counters and maker are kept by the database, not by the person saving
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid()); new.run_count := 0; new.last_run_at := null; new.last_error := null; new.created_at := now();
  else
    new.created_by := old.created_by; new.created_at := old.created_at; new.run_count := old.run_count; new.last_run_at := old.last_run_at;
  end if;
  if not exists (select 1 from public.lists where id = new.trigger_list and board_id = new.board_id) then
    raise exception 'The "when" list must be on this board.' using errcode = '22023';
  end if;
  select * into v_to from public.lists where id = new.action_list and archived_at is null;
  if not found then raise exception 'That list no longer exists.' using errcode = 'P0002'; end if;
  if (select auth.uid()) is not null and not private.can_edit_board(v_to.board_id) then
    raise exception 'You cannot move or copy cards to that board.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if (new.trigger_list, new.action_list, new.action_kind) is distinct from (old.trigger_list, old.action_list, old.action_kind) then
      new.last_error := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger automation_rules_check before insert or update on public.automation_rules for each row execute function private.check_rule();

-- run the rules for a card that has just landed in a list
create function private.run_automations() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r     public.automation_rules;
  v_to  public.lists;
  v_pos double precision;
  v_num int;
  v_new uuid;
begin
  if pg_trigger_depth() > 6 then return null; end if;   -- rule chains stop here (about three rules deep)
  if new.archived_at is not null then return null; end if;
  if tg_op = 'UPDATE' and new.list_id is not distinct from old.list_id then return null; end if;

  for r in
    select * from public.automation_rules
    where trigger_list = new.list_id and enabled
      and (trigger_kind = 'added' or tg_op = 'UPDATE')
      and (trigger_by = 'anyone' or created_by = (select auth.uid()))
    order by created_at
  loop
    begin
      select * into v_to from public.lists where id = r.action_list and archived_at is null;
      if not found then raise exception 'The target list was archived or deleted.'; end if;
      if r.created_by is null or not private.user_can_edit_board(v_to.board_id, r.created_by) then
        raise exception 'The person who made this rule can no longer edit the target board.';
      end if;

      if r.action_place = 'top' then
        select coalesce(min(position), 2048) - 1024 into v_pos from public.cards where list_id = v_to.id and archived_at is null and id <> new.id;
      else
        select coalesce(max(position), 0) + 1024 into v_pos from public.cards where list_id = v_to.id and archived_at is null and id <> new.id;
      end if;

      if r.action_kind = 'move' then
        if v_to.board_id = new.board_id then
          update public.cards set list_id = v_to.id, position = v_pos where id = new.id;
        else
          update public.boards set next_card_number = next_card_number + 1 where id = v_to.board_id returning next_card_number - 1 into v_num;
          delete from public.card_labels where card_id = new.id;
          delete from public.card_members cm where cm.card_id = new.id and not private.can_be_on_board(v_to.board_id, cm.user_id);
          update public.cards set board_id = v_to.board_id, list_id = v_to.id, position = v_pos, number = v_num where id = new.id;
          update public.activity set board_id = v_to.board_id where card_id = new.id;
        end if;
        insert into public.activity (board_id, card_id, actor_id, action, data)
        values (v_to.board_id, new.id, null, 'card.automation',
                jsonb_build_object('rule', r.id, 'do', 'move', 'to', v_to.name,
                                   'board', case when v_to.board_id <> new.board_id then (select code from public.boards where id = v_to.board_id) end));
      else
        update public.boards set next_card_number = next_card_number + 1 where id = v_to.board_id returning next_card_number - 1 into v_num;
        insert into public.cards (board_id, list_id, number, position, title_a, title_b, title_c, title_chosen, description, script, due_at, created_by)
        values (v_to.board_id, v_to.id, v_num, v_pos, new.title_a, new.title_b, new.title_c, coalesce(new.title_chosen, 'a'),
                new.description, new.script, new.due_at, r.created_by)
        returning id into v_new;
        if v_to.board_id = new.board_id then
          insert into public.card_labels (card_id, label_id) select v_new, label_id from public.card_labels where card_id = new.id;
        end if;
        insert into public.activity (board_id, card_id, actor_id, action, data)
        values (v_to.board_id, v_new, null, 'card.automation',
                jsonb_build_object('rule', r.id, 'do', 'copy', 'to', v_to.name,
                                   'from_board', (select code from public.boards where id = new.board_id), 'from_number', new.number));
      end if;

      update public.automation_rules set run_count = run_count + 1, last_run_at = now(), last_error = null where id = r.id;
      if r.action_kind = 'move' then exit; end if;   -- the card has left this list: later rules for it no longer apply
    exception when others then
      update public.automation_rules set last_run_at = now(), last_error = left(sqlerrm, 200) where id = r.id;
      insert into public.notifications (user_id, board_id, card_id, kind, data)
      select r.created_by, r.board_id, new.id, 'automation_failed', private.card_label(new.id) || jsonb_build_object('error', left(sqlerrm, 200))
      where r.created_by is not null;
    end;
  end loop;
  return null;
end;
$$;
create trigger cards_automation after insert or update of list_id on public.cards for each row execute function private.run_automations();

alter publication supabase_realtime add table public.automation_rules;
