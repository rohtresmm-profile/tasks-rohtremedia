-- Rohtrello · Automation v2 (2026-12-02): many triggers, several actions per rule
--
-- A rule is now one trigger (jsonb) and a list of actions (jsonb array),
-- like Trello's rule builder. The database fires rules from every event:
--
--   Card move     card added to the board; added to list X; moved into list X;
--                 moved out of list X; archived; restored
--   Card changes  marked complete / not complete; label added / removed;
--                 member added / removed
--   Dates         due date set / removed
--   Checklists    an item checked; every checklist item on the card done
--   Card content  a comment posted; a link or file added
--   Fields        a custom field set or changed
--   every trigger: by anyone, or only by the rule's maker
--
-- Actions, run in order on the card:
--   move / copy to the top or bottom of a list (this or another board);
--   archive; mark complete / not complete; add / remove a label;
--   add / remove a member (a person, or the rule's maker); set the due date
--   N days from now; remove the due date; post a comment (as the rule's maker).
--
-- Same safety as v1: a failing rule never blocks the person's change, keeps
-- the reason and notifies its maker; chains stop at a fixed depth.

drop trigger if exists cards_automation on public.cards;
drop function if exists private.run_automations();

alter table public.automation_rules
  add column trigger jsonb,
  add column actions jsonb;

update public.automation_rules set
  trigger = jsonb_build_object('type', case trigger_kind when 'added' then 'card_added_list' else 'card_moved_into' end,
                               'list', trigger_list, 'by', trigger_by),
  actions = jsonb_build_array(jsonb_build_object('type', action_kind, 'list', action_list, 'place', action_place));

drop index if exists public.automation_rules_trigger_idx;
alter table public.automation_rules
  drop column trigger_kind, drop column trigger_list, drop column trigger_by,
  drop column action_kind, drop column action_list, drop column action_place;
alter table public.automation_rules
  alter column trigger set not null,
  alter column actions set not null,
  add constraint automation_rules_trigger_type check (trigger ->> 'type' in (
    'card_added_board', 'card_added_list', 'card_moved_into', 'card_moved_out', 'card_archived', 'card_unarchived',
    'card_complete', 'card_incomplete', 'label_added', 'label_removed', 'member_added', 'member_removed',
    'due_set', 'due_removed', 'item_checked', 'checklist_done', 'comment_added', 'link_added', 'field_set')),
  add constraint automation_rules_by check (trigger ->> 'by' in ('anyone', 'me')),
  add constraint automation_rules_actions check (jsonb_typeof(actions) = 'array' and jsonb_array_length(actions) between 1 and 6);
create index automation_rules_event_idx on public.automation_rules (board_id, (trigger ->> 'type')) where enabled;

-- ---------------------------------------------------------------- checks on save
create or replace function private.check_rule() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  v_to public.lists;
  v_id text;
begin
  if pg_trigger_depth() > 1 then return new; end if;   -- the rule runner updating its own counters
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid()); new.run_count := 0; new.last_run_at := null; new.last_error := null; new.created_at := now();
  else
    new.created_by := old.created_by; new.created_at := old.created_at; new.run_count := old.run_count; new.last_run_at := old.last_run_at;
    new.updated_at := now();
    if new.trigger is distinct from old.trigger or new.actions is distinct from old.actions then new.last_error := null; end if;
  end if;

  -- the trigger's list, label and field belong to this board
  v_id := new.trigger ->> 'list';
  if new.trigger ->> 'type' in ('card_added_list', 'card_moved_into', 'card_moved_out') then
    if v_id is null or not exists (select 1 from public.lists where id = v_id::uuid and board_id = new.board_id) then
      raise exception 'Pick a list on this board for the trigger.' using errcode = '22023';
    end if;
  end if;
  v_id := new.trigger ->> 'label';
  if v_id is not null and not exists (select 1 from public.board_labels where id = v_id::uuid and board_id = new.board_id) then
    raise exception 'That label is not on this board.' using errcode = '22023';
  end if;
  v_id := new.trigger ->> 'field';
  if v_id is not null and not exists (select 1 from public.custom_fields where id = v_id::uuid and board_id = new.board_id) then
    raise exception 'That field is not on this board.' using errcode = '22023';
  end if;

  for a in select * from jsonb_array_elements(new.actions) loop
    case a ->> 'type'
      when 'move', 'copy' then
        select * into v_to from public.lists where id = (a ->> 'list')::uuid and archived_at is null;
        if not found then raise exception 'Pick a list to move or copy to.' using errcode = '22023'; end if;
        if (select auth.uid()) is not null and not private.can_edit_board(v_to.board_id) then
          raise exception 'You cannot move or copy cards to that board.' using errcode = '42501';
        end if;
        if v_to.id::text = new.trigger ->> 'list' and new.trigger ->> 'type' in ('card_added_list', 'card_moved_into') then
          raise exception 'A rule cannot move or copy a card into the list it watches.' using errcode = '22023';
        end if;
        if coalesce(a ->> 'place', 'top') not in ('top', 'bottom') then raise exception 'Pick top or bottom.' using errcode = '22023'; end if;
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
  return new;
end;
$$;

-- ---------------------------------------------------------------- one action
create function private.rule_action(r public.automation_rules, a jsonb, p_card uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c     public.cards;
  v_to  public.lists;
  v_pos double precision;
  v_num int;
  v_new uuid;
  v_who uuid;
  v_log jsonb := jsonb_build_object('rule', r.id, 'do', a ->> 'type');
begin
  select * into c from public.cards where id = p_card;
  if not found then return; end if;   -- deleted by an earlier step

  case a ->> 'type'
    when 'move', 'copy' then
      select * into v_to from public.lists where id = (a ->> 'list')::uuid and archived_at is null;
      if not found then raise exception 'The target list was archived or deleted.'; end if;
      if not private.user_can_edit_board(v_to.board_id, r.created_by) then
        raise exception 'The person who made this rule can no longer edit the target board.';
      end if;
      if coalesce(a ->> 'place', 'top') = 'top' then
        select coalesce(min(position), 2048) - 1024 into v_pos from public.cards where list_id = v_to.id and archived_at is null and id <> c.id;
      else
        select coalesce(max(position), 0) + 1024 into v_pos from public.cards where list_id = v_to.id and archived_at is null and id <> c.id;
      end if;
      v_log := v_log || jsonb_build_object('to', v_to.name);
      if a ->> 'type' = 'move' then
        if v_to.id = c.list_id then return; end if;
        if v_to.board_id = c.board_id then
          update public.cards set list_id = v_to.id, position = v_pos where id = c.id;
        else
          update public.boards set next_card_number = next_card_number + 1 where id = v_to.board_id returning next_card_number - 1 into v_num;
          delete from public.card_labels where card_id = c.id;
          delete from public.card_members cm where cm.card_id = c.id and not private.can_be_on_board(v_to.board_id, cm.user_id);
          update public.cards set board_id = v_to.board_id, list_id = v_to.id, position = v_pos, number = v_num where id = c.id;
          update public.activity set board_id = v_to.board_id where card_id = c.id;
          v_log := v_log || jsonb_build_object('board', (select code from public.boards where id = v_to.board_id));
        end if;
        insert into public.activity (board_id, card_id, actor_id, action, data) values (v_to.board_id, c.id, null, 'card.automation', v_log);
      else
        update public.boards set next_card_number = next_card_number + 1 where id = v_to.board_id returning next_card_number - 1 into v_num;
        insert into public.cards (board_id, list_id, number, position, title_a, title_b, title_c, title_chosen, description, script, due_at, created_by)
        values (v_to.board_id, v_to.id, v_num, v_pos, c.title_a, c.title_b, c.title_c, coalesce(c.title_chosen, 'a'), c.description, c.script, c.due_at, r.created_by)
        returning id into v_new;
        if v_to.board_id = c.board_id then
          insert into public.card_labels (card_id, label_id) select v_new, label_id from public.card_labels where card_id = c.id;
        end if;
        insert into public.activity (board_id, card_id, actor_id, action, data)
        values (v_to.board_id, v_new, null, 'card.automation',
                v_log || jsonb_build_object('from_board', (select code from public.boards where id = c.board_id), 'from_number', c.number));
      end if;
      return;
    when 'archive' then
      if c.archived_at is not null then return; end if;
      update public.cards set archived_at = now() where id = c.id;
    when 'complete' then
      if c.completed_at is not null then return; end if;
      update public.cards set completed_at = now() where id = c.id;
    when 'incomplete' then
      if c.completed_at is null then return; end if;
      update public.cards set completed_at = null where id = c.id;
    when 'add_label' then
      if not exists (select 1 from public.board_labels where id = (a ->> 'label')::uuid and board_id = c.board_id) then return; end if;   -- card left the board
      insert into public.card_labels (card_id, label_id) values (c.id, (a ->> 'label')::uuid) on conflict do nothing;
      if not found then return; end if;
      v_log := v_log || jsonb_build_object('label', (select name from public.board_labels where id = (a ->> 'label')::uuid));
    when 'remove_label' then
      delete from public.card_labels where card_id = c.id and label_id = (a ->> 'label')::uuid;
      if not found then return; end if;
      v_log := v_log || jsonb_build_object('label', (select name from public.board_labels where id = (a ->> 'label')::uuid));
    when 'add_member', 'remove_member' then
      v_who := case when a ->> 'member' = 'maker' then r.created_by else (a ->> 'member')::uuid end;
      if v_who is null then return; end if;
      if a ->> 'type' = 'add_member' then
        if not private.can_be_on_board(c.board_id, v_who) then raise exception 'That person is not on this board any more.'; end if;
        insert into public.card_members (card_id, user_id) values (c.id, v_who) on conflict do nothing;
      else
        delete from public.card_members where card_id = c.id and user_id = v_who;
      end if;
      if not found then return; end if;
      v_log := v_log || jsonb_build_object('member', (select coalesce(nullif(name, ''), email) from public.profiles where id = v_who));
    when 'set_due' then
      update public.cards set due_at = now() + make_interval(days => (a ->> 'days')::int) where id = c.id;
      v_log := v_log || jsonb_build_object('days', (a ->> 'days')::int);
    when 'remove_due' then
      if c.due_at is null then return; end if;
      update public.cards set due_at = null where id = c.id;
    when 'comment' then
      insert into public.comments (card_id, author_id, body) values (c.id, r.created_by, btrim(a ->> 'text'));
      return;   -- the comment logs itself
    else
      raise exception 'Unknown action.';
  end case;
  insert into public.activity (board_id, card_id, actor_id, action, data)
  values ((select board_id from public.cards where id = c.id), c.id, null, 'card.automation', v_log);
end;
$$;
revoke all on function private.rule_action(public.automation_rules, jsonb, uuid) from public;

-- ---------------------------------------------------------------- fire the rules for one event on one card
create function private.fire_rules(p_card uuid, p_event text, p_ctx jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r     public.automation_rules;
  a     jsonb;
  v_board uuid;
  v_archived timestamptz;
begin
  if pg_trigger_depth() > 10 then return; end if;   -- rule chains stop here
  select board_id, archived_at into v_board, v_archived from public.cards where id = p_card;
  if v_board is null then return; end if;
  if v_archived is not null and p_event <> 'card_archived' then return; end if;

  for r in
    select * from public.automation_rules
    where board_id = v_board and enabled and trigger ->> 'type' = p_event
      and (trigger ->> 'by' = 'anyone' or created_by = (select auth.uid()))
      and (trigger ->> 'list'   is null or trigger ->> 'list'   = p_ctx ->> 'list')
      and (trigger ->> 'label'  is null or trigger ->> 'label'  = p_ctx ->> 'label')
      and (trigger ->> 'field'  is null or trigger ->> 'field'  = p_ctx ->> 'field')
      and (trigger ->> 'member' is null or trigger ->> 'member' = p_ctx ->> 'member'
           or (trigger ->> 'member' = 'maker' and created_by::text = p_ctx ->> 'member'))
    order by created_at
  loop
    begin
      if r.created_by is null then raise exception 'The person who made this rule no longer exists.'; end if;
      for a in select * from jsonb_array_elements(r.actions) loop
        perform private.rule_action(r, a, p_card);
      end loop;
      update public.automation_rules set run_count = run_count + 1, last_run_at = now(), last_error = null where id = r.id;
    exception when others then
      update public.automation_rules set last_run_at = now(), last_error = left(sqlerrm, 200) where id = r.id;
      insert into public.notifications (user_id, board_id, card_id, kind, data)
      select r.created_by, r.board_id, p_card, 'automation_failed', private.card_label(p_card) || jsonb_build_object('error', left(sqlerrm, 200))
      where r.created_by is not null and exists (select 1 from public.cards where id = p_card);
    end;
  end loop;
end;
$$;
revoke all on function private.fire_rules(uuid, text, jsonb) from public;

-- ---------------------------------------------------------------- event sources
create function private.rules_on_card() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.fire_rules(new.id, 'card_added_board');
    perform private.fire_rules(new.id, 'card_added_list', jsonb_build_object('list', new.list_id));
    return null;
  end if;
  if new.board_id is distinct from old.board_id then
    perform private.fire_rules(new.id, 'card_added_board');
    perform private.fire_rules(new.id, 'card_added_list', jsonb_build_object('list', new.list_id));
  elsif new.list_id is distinct from old.list_id then
    perform private.fire_rules(new.id, 'card_moved_out', jsonb_build_object('list', old.list_id));
    perform private.fire_rules(new.id, 'card_added_list', jsonb_build_object('list', new.list_id));
    perform private.fire_rules(new.id, 'card_moved_into', jsonb_build_object('list', new.list_id));
  end if;
  if (old.archived_at is null) and (new.archived_at is not null) then perform private.fire_rules(new.id, 'card_archived'); end if;
  if (old.archived_at is not null) and (new.archived_at is null) then perform private.fire_rules(new.id, 'card_unarchived'); end if;
  if (old.completed_at is null) and (new.completed_at is not null) then perform private.fire_rules(new.id, 'card_complete'); end if;
  if (old.completed_at is not null) and (new.completed_at is null) then perform private.fire_rules(new.id, 'card_incomplete'); end if;
  if new.due_at is distinct from old.due_at then
    perform private.fire_rules(new.id, case when new.due_at is null then 'due_removed' else 'due_set' end);
  end if;
  return null;
end;
$$;
create trigger cards_rules after insert or update of board_id, list_id, archived_at, completed_at, due_at on public.cards
  for each row execute function private.rules_on_card();

create function private.rules_on_label() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform private.fire_rules(new.card_id, 'label_added', jsonb_build_object('label', new.label_id));
  else perform private.fire_rules(old.card_id, 'label_removed', jsonb_build_object('label', old.label_id)); end if;
  return null;
end;
$$;
create trigger card_labels_rules after insert or delete on public.card_labels for each row execute function private.rules_on_label();

create function private.rules_on_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform private.fire_rules(new.card_id, 'member_added', jsonb_build_object('member', new.user_id));
  else perform private.fire_rules(old.card_id, 'member_removed', jsonb_build_object('member', old.user_id)); end if;
  return null;
end;
$$;
create trigger card_members_rules after insert or delete on public.card_members for each row execute function private.rules_on_member();

create function private.rules_on_item() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid;
begin
  if not (new.done and not coalesce(old.done, false)) then return null; end if;
  v_card := private.checklist_card(new.checklist_id);
  perform private.fire_rules(v_card, 'item_checked');
  if not exists (select 1 from public.checklist_items i join public.checklists l on l.id = i.checklist_id where l.card_id = v_card and not i.done) then
    perform private.fire_rules(v_card, 'checklist_done');
  end if;
  return null;
end;
$$;
create trigger checklist_items_rules after update of done on public.checklist_items for each row execute function private.rules_on_item();

create function private.rules_on_comment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.fire_rules(new.card_id, 'comment_added');
  return null;
end;
$$;
create trigger comments_rules after insert on public.comments for each row execute function private.rules_on_comment();

create function private.rules_on_link() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.fire_rules(new.card_id, 'link_added');
  return null;
end;
$$;
create trigger card_links_rules after insert on public.card_links for each row execute function private.rules_on_link();
create trigger attachments_rules after insert on public.attachments for each row execute function private.rules_on_link();

create function private.rules_on_field() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.fire_rules(new.card_id, 'field_set', jsonb_build_object('field', new.field_id));
  return null;
end;
$$;
create trigger card_field_values_rules after insert or update on public.card_field_values for each row execute function private.rules_on_field();
