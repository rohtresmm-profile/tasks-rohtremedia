-- Phase 7C: more Trello-style endpoints (lists, labels, comment edit, card copy).
-- Same pattern as api_do / api_board: act as the admin who made the key.

create or replace function public.api_board(p_actor uuid, p_board uuid, p_op text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_list public.lists;
  v_label public.board_labels;
  v_name text;
  a jsonb := coalesce(p_args, '{}'::jsonb);
begin
  if not exists (select 1 from public.profiles where id = p_actor and is_owner and suspended_at is null) then
    raise exception 'The admin who made this API key is no longer an active admin.' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_actor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if not exists (select 1 from public.boards where id = p_board) then
    raise exception 'Board not found.' using errcode = 'P0002';
  end if;

  if p_op in ('list_update', 'list_archive', 'list_restore') then
    select * into v_list from public.lists where id = (a->>'list_id')::uuid and board_id = p_board;
    if not found then raise exception 'That list is not on this board.' using errcode = 'P0002'; end if;
  elsif p_op in ('label_update', 'label_delete') then
    select * into v_label from public.board_labels where id = (a->>'label_id')::uuid and board_id = p_board;
    if not found then raise exception 'That label is not on this board.' using errcode = 'P0002'; end if;
  end if;

  case p_op
  when 'label' then
    insert into public.board_labels (board_id, name, color, position)
    values (p_board, coalesce(btrim(a->>'name'), ''), coalesce(a->>'color', 'none'),
            coalesce((select max(position) from public.board_labels where board_id = p_board), 0) + 1)
    returning id into v_id;

  when 'label_update' then
    update public.board_labels set
      name  = case when a ? 'name' then coalesce(btrim(a->>'name'), '') else name end,
      color = case when a ? 'color' then coalesce(a->>'color', 'none') else color end
    where id = v_label.id;
    v_id := v_label.id;

  when 'label_delete' then
    delete from public.board_labels where id = v_label.id;
    v_id := v_label.id;

  when 'list_create' then
    v_name := btrim(a->>'name');
    if v_name is null or char_length(v_name) not between 1 and 60 then
      raise exception 'A list name needs 1 to 60 characters.' using errcode = '22023';
    end if;
    insert into public.lists (board_id, name, position)
    values (p_board, v_name,
            case when a->>'position' = 'top'
                 then coalesce((select min(position) from public.lists where board_id = p_board and archived_at is null), 1024) - 1024
                 else coalesce((select max(position) from public.lists where board_id = p_board and archived_at is null), 0) + 1024 end)
    returning id into v_id;
    insert into public.activity (board_id, card_id, actor_id, action, data) values (p_board, null, p_actor, 'list.create', jsonb_build_object('list', v_name));

  when 'list_update' then
    if a ? 'name' and (btrim(a->>'name') is null or char_length(btrim(a->>'name')) not between 1 and 60) then
      raise exception 'A list name needs 1 to 60 characters.' using errcode = '22023';
    end if;
    update public.lists set
      name  = case when a ? 'name' then btrim(a->>'name') else name end,
      color = case when a ? 'color' then a->>'color' else color end
    where id = v_list.id;
    v_id := v_list.id;

  when 'list_archive' then
    if exists (select 1 from public.cards where list_id = v_list.id and archived_at is null) then
      raise exception 'Move or archive its cards first; only empty lists can be archived.' using errcode = '22023';
    end if;
    update public.lists set archived_at = now(), kind = 'normal' where id = v_list.id;
    insert into public.activity (board_id, card_id, actor_id, action, data) values (p_board, null, p_actor, 'list.archive', jsonb_build_object('list', v_list.name));
    v_id := v_list.id;

  when 'list_restore' then
    update public.lists set archived_at = null where id = v_list.id;
    v_id := v_list.id;

  else
    raise exception 'Unknown operation.' using errcode = '22023';
  end case;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke all on function public.api_board(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.api_board(uuid, uuid, text, jsonb) to service_role;

-- Card-level extras: edit a comment the key's admin wrote; copy a card (text, checklists, labels).
create function public.api_card_extra(p_actor uuid, p_card uuid, p_op text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v public.cards; v_list public.lists; a jsonb := coalesce(p_args, '{}'::jsonb);
begin
  if not exists (select 1 from public.profiles where id = p_actor and is_owner and suspended_at is null) then
    raise exception 'The admin who made this API key is no longer an active admin.' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_actor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  select * into v from public.cards where id = p_card and not is_template and archived_at is null;
  if not found then raise exception 'That card no longer exists.' using errcode = 'P0002'; end if;

  if p_op = 'comment_edit' then
    update public.comments set body = btrim(a->>'body')
    where id = (a->>'id')::uuid and card_id = p_card and author_id = p_actor returning id into v_id;
    if v_id is null then raise exception 'Only comments written with this key''s admin can be edited.' using errcode = 'P0002'; end if;

  elsif p_op = 'copy' then
    select * into v_list from public.lists where id = coalesce((a->>'list_id')::uuid, v.list_id) and archived_at is null;
    if not found or v_list.board_id <> v.board_id then
      raise exception 'Copy into a list on the same board.' using errcode = '22023';
    end if;
    select id into v_id from public.copy_card(p_card, v_list.id, coalesce(nullif(btrim(a->>'title'), ''), coalesce(v.title_a, 'Copy')));

  else
    raise exception 'Unknown operation.' using errcode = '22023';
  end if;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke all on function public.api_card_extra(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.api_card_extra(uuid, uuid, text, jsonb) to service_role;
