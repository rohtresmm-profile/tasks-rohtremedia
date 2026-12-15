-- Phase 7B: more of the card through the API, for n8n, upload-post and AI agents.
-- public.api_do acts as the admin who made the key (same as api_card), so
-- activity, notifications, automations and every database rule work as in the app.
-- The route has already checked that the card is inside the key's boards; every
-- child row (checklist, item, label, link, comment) is checked to belong to that card.

create function public.api_do(p_actor uuid, p_card uuid, p_op text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.cards;
  v_id uuid;
  v_field public.custom_fields;
  a jsonb := coalesce(p_args, '{}'::jsonb);
begin
  if not exists (select 1 from public.profiles where id = p_actor and is_owner and suspended_at is null) then
    raise exception 'The admin who made this API key is no longer an active admin.' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_actor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_actor::text, true);

  select * into v from public.cards where id = p_card and not is_template;
  if not found then raise exception 'That card no longer exists.' using errcode = 'P0002'; end if;
  if v.archived_at is not null and p_op <> 'restore' then
    raise exception 'That card is archived. Restore it first.' using errcode = 'P0002';
  end if;

  case p_op
  -- Comments ---------------------------------------------------------------
  when 'comment' then
    insert into public.comments (card_id, author_id, body) values (p_card, p_actor, btrim(a->>'body')) returning id into v_id;

  when 'comment_delete' then
    delete from public.comments where id = (a->>'id')::uuid and card_id = p_card returning id into v_id;

  -- Checklists -------------------------------------------------------------
  when 'checklist' then
    insert into public.checklists (card_id, title, position)
    values (p_card, coalesce(nullif(btrim(a->>'title'), ''), 'Checklist'),
            coalesce((select max(position) from public.checklists where card_id = p_card), 0) + 1024)
    returning id into v_id;

  when 'checklist_delete' then
    delete from public.checklists where id = (a->>'id')::uuid and card_id = p_card returning id into v_id;

  when 'item' then
    select id into v_id from public.checklists where id = (a->>'checklist_id')::uuid and card_id = p_card;
    if v_id is null then raise exception 'That checklist is not on this card.' using errcode = 'P0002'; end if;
    if a ? 'assignee_id' and a->>'assignee_id' is not null and not private.can_be_on_board(v.board_id, (a->>'assignee_id')::uuid) then
      raise exception 'Only people on this board can be assigned.' using errcode = '22023';
    end if;
    insert into public.checklist_items (checklist_id, text, position, due_at, assignee_id)
    values (v_id, btrim(a->>'text'),
            coalesce((select max(position) from public.checklist_items where checklist_id = v_id), 0) + 1024,
            (a->>'due_at')::timestamptz, (a->>'assignee_id')::uuid)
    returning id into v_id;

  when 'item_set' then
    select i.id into v_id from public.checklist_items i join public.checklists c on c.id = i.checklist_id
    where i.id = (a->>'id')::uuid and c.card_id = p_card;
    if v_id is null then raise exception 'That checklist item is not on this card.' using errcode = 'P0002'; end if;
    if a ? 'assignee_id' and a->>'assignee_id' is not null and not private.can_be_on_board(v.board_id, (a->>'assignee_id')::uuid) then
      raise exception 'Only people on this board can be assigned.' using errcode = '22023';
    end if;
    update public.checklist_items set
      text        = case when a ? 'text' then btrim(a->>'text') else text end,
      done        = case when a ? 'done' then (a->>'done')::boolean else done end,
      due_at      = case when a ? 'due_at' then (a->>'due_at')::timestamptz else due_at end,
      assignee_id = case when a ? 'assignee_id' then (a->>'assignee_id')::uuid else assignee_id end
    where id = v_id;

  when 'item_delete' then
    delete from public.checklist_items i using public.checklists c
    where i.id = (a->>'id')::uuid and c.id = i.checklist_id and c.card_id = p_card returning i.id into v_id;

  -- Labels and members -----------------------------------------------------
  when 'label_add' then
    select id into v_id from public.board_labels where id = (a->>'label_id')::uuid and board_id = v.board_id;
    if v_id is null then raise exception 'That label is not on this card''s board.' using errcode = 'P0002'; end if;
    insert into public.card_labels (card_id, label_id) values (p_card, v_id) on conflict do nothing;

  when 'label_remove' then
    delete from public.card_labels where card_id = p_card and label_id = (a->>'label_id')::uuid returning label_id into v_id;

  when 'member_add' then
    v_id := (a->>'user_id')::uuid;
    if not private.can_be_on_board(v.board_id, v_id) then
      raise exception 'Only people on this board can be added to its cards.' using errcode = '22023';
    end if;
    insert into public.card_members (card_id, user_id) values (p_card, v_id) on conflict do nothing;

  when 'member_remove' then
    delete from public.card_members where card_id = p_card and user_id = (a->>'user_id')::uuid returning user_id into v_id;

  -- Custom fields (value shape is checked by the card_field_values trigger) -
  when 'field' then
    select * into v_field from public.custom_fields where id = (a->>'field_id')::uuid and board_id = v.board_id;
    if not found then raise exception 'That field is not on this card''s board.' using errcode = 'P0002'; end if;
    if a->'value' is null or jsonb_typeof(a->'value') = 'null' then
      delete from public.card_field_values where card_id = p_card and field_id = v_field.id;
    else
      insert into public.card_field_values (card_id, field_id, value_text, value_number, value_date, value_bool, option_id, member_id)
      values (p_card, v_field.id,
              case when v_field.type = 'text' then a->>'value' end,
              case when v_field.type = 'number' then (a->>'value')::numeric end,
              case when v_field.type = 'date' then (a->>'value')::timestamptz end,
              case when v_field.type = 'checkbox' then (a->>'value')::boolean end,
              case when v_field.type = 'dropdown' then (a->>'value')::uuid end,
              case when v_field.type = 'member' then (a->>'value')::uuid end)
      on conflict (card_id, field_id) do update set
        value_text = excluded.value_text, value_number = excluded.value_number, value_date = excluded.value_date,
        value_bool = excluded.value_bool, option_id = excluded.option_id, member_id = excluded.member_id;
    end if;
    v_id := v_field.id;

  -- Links and reference videos (kind and title are worked out by the route) -
  when 'link' then
    insert into public.card_links (card_id, kind, title, url, position, created_by)
    values (p_card, a->>'kind', coalesce(a->>'title', ''), a->>'url', extract(epoch from clock_timestamp()) * 1000, p_actor)
    returning id into v_id;

  when 'link_delete' then
    delete from public.card_links where id = (a->>'id')::uuid and card_id = p_card returning id into v_id;

  -- Script: a new version becomes the current script; the newest 4 are kept --
  when 'script' then
    insert into public.script_versions (card_id, body, source, file_name, created_by)
    values (p_card, a->>'body', 'paste', coalesce(a->>'file_name', ''), p_actor) returning id into v_id;
    update public.cards set script = a->>'body' where id = p_card;
    delete from public.script_versions where card_id = p_card and id not in (
      select id from public.script_versions where card_id = p_card order by created_at desc limit 4);

  -- Archive and restore ----------------------------------------------------
  when 'archive' then
    update public.cards set archived_at = now() where id = p_card;
    v_id := p_card;

  when 'restore' then
    update public.cards set archived_at = null where id = p_card;
    v_id := p_card;

  else
    raise exception 'Unknown operation.' using errcode = '22023';
  end case;

  if v_id is null then raise exception 'Not found on this card.' using errcode = 'P0002'; end if;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke all on function public.api_do(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.api_do(uuid, uuid, text, jsonb) to service_role;

-- Board-level: create a label (for agents that tag cards with new labels).
create function public.api_board(p_actor uuid, p_board uuid, p_op text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; a jsonb := coalesce(p_args, '{}'::jsonb);
begin
  if not exists (select 1 from public.profiles where id = p_actor and is_owner and suspended_at is null) then
    raise exception 'The admin who made this API key is no longer an active admin.' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_actor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if not exists (select 1 from public.boards where id = p_board) then
    raise exception 'Board not found.' using errcode = 'P0002';
  end if;
  if p_op = 'label' then
    insert into public.board_labels (board_id, name, color, position)
    values (p_board, coalesce(btrim(a->>'name'), ''), coalesce(a->>'color', 'none'),
            coalesce((select max(position) from public.board_labels where board_id = p_board), 0) + 1)
    returning id into v_id;
  else
    raise exception 'Unknown operation.' using errcode = '22023';
  end if;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke all on function public.api_board(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.api_board(uuid, uuid, text, jsonb) to service_role;
