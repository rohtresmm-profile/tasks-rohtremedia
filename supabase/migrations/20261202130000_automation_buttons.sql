-- Rohtrello · Automation: Card buttons and Board buttons (2026-12-02)
--
--   card_button   a named button shown on every open card of the board;
--                 pressing it runs the actions on that card.
--                 trigger = {type: 'card_button', name: text (1-30)}
--   board_button  a named button in the board bar; pressing it runs the
--                 actions on every open card in a chosen list, and/or
--                 creates a card.
--                 trigger = {type: 'board_button', name: text (1-30), list: uuid?}
--
-- Anyone who can edit the board may press a button (press_card_button /
-- press_board_button). The actions run with the rights of the person who
-- made the button, as other rules do. A press that cannot finish changes
-- nothing and returns the reason, which is also kept on the rule.

alter table public.automation_rules drop constraint automation_rules_trigger_type;
alter table public.automation_rules add constraint automation_rules_trigger_type check (trigger ->> 'type' in (
  'card_added_board', 'card_added_list', 'card_moved_into', 'card_moved_out', 'card_archived', 'card_unarchived',
  'card_complete', 'card_incomplete', 'label_added', 'label_removed', 'member_added', 'member_removed',
  'due_set', 'due_removed', 'item_checked', 'checklist_done', 'comment_added', 'link_added', 'field_set',
  'schedule', 'due', 'card_button', 'board_button'));

create or replace function private.check_rule() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  v_to public.lists;
  v_id text;
  v_type text := new.trigger ->> 'type';
  v_timed boolean := (new.trigger ->> 'type') in ('schedule', 'due');
  v_card_actions int := 0;
begin
  if pg_trigger_depth() > 1 or current_setting('rohtrello.rule_runner', true) = 'on' then return new; end if;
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
  elsif v_type in ('card_button', 'board_button') then
    if char_length(btrim(coalesce(new.trigger ->> 'name', ''))) not between 1 and 30 or (new.trigger ->> 'name') ~ '[<>]' then
      raise exception 'Give the button a name of 1 to 30 characters.' using errcode = '22023';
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
          if v_type not in ('schedule', 'board_button') then raise exception 'Only scheduled rules and board buttons can create cards.' using errcode = '22023'; end if;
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
  if v_type in ('schedule', 'board_button') and v_card_actions > 0 and new.trigger ->> 'list' is null then
    raise exception 'Pick the list whose cards the actions change.' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- the outcome of a press: {ok, n} or {ok: false, error}
create function private.press(r public.automation_rules, p_card uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  perform private.rule_runner_on();
  begin
    v_n := private.run_timed(r, p_card);
  exception when others then
    update public.automation_rules set last_run_at = now(), last_error = left(sqlerrm, 200) where id = r.id;
    return jsonb_build_object('ok', false, 'error', left(sqlerrm, 200));
  end;
  update public.automation_rules set run_count = run_count + 1, last_run_at = now(), last_error = null where id = r.id;
  return jsonb_build_object('ok', true, 'n', v_n);
end;
$$;
revoke all on function private.press(public.automation_rules, uuid) from public;

create function public.press_card_button(p_rule uuid, p_card uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.automation_rules;
begin
  select * into r from public.automation_rules where id = p_rule and enabled and trigger ->> 'type' = 'card_button';
  if not found then raise exception 'That button was switched off or deleted.' using errcode = 'P0002'; end if;
  if not private.can_edit_board(r.board_id) then raise exception 'You cannot change cards on this board.' using errcode = '42501'; end if;
  if not exists (select 1 from public.cards where id = p_card and board_id = r.board_id and archived_at is null) then
    raise exception 'That card is not open on this board.' using errcode = 'P0002';
  end if;
  return private.press(r, p_card);
end;
$$;
revoke all on function public.press_card_button(uuid, uuid) from public, anon;
grant execute on function public.press_card_button(uuid, uuid) to authenticated;

create function public.press_board_button(p_rule uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.automation_rules;
begin
  select * into r from public.automation_rules where id = p_rule and enabled and trigger ->> 'type' = 'board_button';
  if not found then raise exception 'That button was switched off or deleted.' using errcode = 'P0002'; end if;
  if not private.can_edit_board(r.board_id) then raise exception 'You cannot change cards on this board.' using errcode = '42501'; end if;
  return private.press(r, null);
end;
$$;
revoke all on function public.press_board_button(uuid) from public, anon;
grant execute on function public.press_board_button(uuid) to authenticated;
