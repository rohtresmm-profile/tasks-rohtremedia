-- Rohtrello · phase 3: boards, lists, cards
--
-- 1. create_card(list, title): gives the card the board's next number
--    (TFV-001, TFV-002, ...) in one step, so two people adding cards at the
--    same moment never get the same number. Runs as definer because editors
--    may not update the board row that holds the counter; it checks
--    can_edit_board itself first.
-- 2. move_card(card, list, position): moves a card (fractional positions) and
--    logs the move. Runs with the caller's rights, so row-level security still
--    decides who may move what. Extra rule from the roles table
--    (PROJECT_DEVELOPMENT.md section 2): only managers and admins move cards
--    into or out of the Done ("Published") list.
-- 3. rebalance_list / rebalance_lists: re-space positions when two neighbours
--    get too close after many moves.
-- 4. Realtime: lists and cards join the supabase_realtime publication so open
--    boards update live. Realtime applies the same row-level security.

create function public.create_card(p_list uuid, p_title text)
returns public.cards language plpgsql security definer set search_path = '' as $$
declare
  v_board uuid;
  v_kind  public.list_kind;
  v_num   int;
  v_pos   double precision;
  v_card  public.cards;
begin
  select l.board_id, l.kind into v_board, v_kind
  from public.lists l where l.id = p_list and l.archived_at is null;
  if v_board is null then
    raise exception 'That list no longer exists.' using errcode = 'P0002';
  end if;
  if not private.can_edit_board(v_board) then
    raise exception 'You cannot add cards on this board.' using errcode = '42501';
  end if;
  if v_kind <> 'normal' then
    raise exception 'New cards start in a normal list, not in Ready or Done.' using errcode = '22023';
  end if;

  update public.boards set next_card_number = next_card_number + 1
  where id = v_board
  returning next_card_number - 1 into v_num;

  select coalesce(max(c.position), 0) + 1024 into v_pos
  from public.cards c where c.list_id = p_list and c.archived_at is null;

  insert into public.cards (board_id, list_id, number, position, title_a, title_chosen, created_by)
  values (v_board, p_list, v_num, v_pos, btrim(p_title), 'A', (select auth.uid()))
  returning * into v_card;

  insert into public.activity (board_id, card_id, actor_id, action, data)
  values (v_board, v_card.id, (select auth.uid()), 'card.create',
          jsonb_build_object('list', (select name from public.lists where id = p_list)));
  return v_card;
end;
$$;
revoke all on function public.create_card(uuid, text) from public, anon;
grant execute on function public.create_card(uuid, text) to authenticated;

create function public.move_card(p_card uuid, p_list uuid, p_position double precision)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_card public.cards;
  v_from public.lists;
  v_to   public.lists;
begin
  if p_position is null or p_position = 'NaN'::double precision or p_position in ('Infinity', '-Infinity') then
    raise exception 'Bad position.' using errcode = '22023';
  end if;
  select * into v_card from public.cards where id = p_card and archived_at is null;
  if not found then raise exception 'That card no longer exists.' using errcode = 'P0002'; end if;
  select * into v_from from public.lists where id = v_card.list_id;
  select * into v_to from public.lists where id = p_list and board_id = v_card.board_id and archived_at is null;
  if not found then raise exception 'That list no longer exists.' using errcode = 'P0002'; end if;

  if v_from.id <> v_to.id and 'done' in (v_from.kind, v_to.kind) and not private.can_manage_board(v_card.board_id) then
    raise exception 'Only a manager can move cards into or out of %.', (case when v_to.kind = 'done' then v_to.name else v_from.name end)
      using errcode = '42501';
  end if;

  update public.cards set list_id = p_list, position = p_position where id = p_card;
  if not found then
    raise exception 'You cannot move cards on this board.' using errcode = '42501';
  end if;

  if v_from.id <> v_to.id then
    insert into public.activity (board_id, card_id, actor_id, action, data)
    values (v_card.board_id, p_card, (select auth.uid()), 'card.move',
            jsonb_build_object('from', v_from.name, 'to', v_to.name));
  end if;
end;
$$;
revoke all on function public.move_card(uuid, uuid, double precision) from public, anon;
grant execute on function public.move_card(uuid, uuid, double precision) to authenticated;

create function public.rebalance_list(p_list uuid)
returns void language sql security invoker set search_path = '' as $$
  update public.cards c set position = r.n * 1024
  from (select id, row_number() over (order by position, created_at) as n
        from public.cards where list_id = p_list and archived_at is null) r
  where c.id = r.id;
$$;
revoke all on function public.rebalance_list(uuid) from public, anon;
grant execute on function public.rebalance_list(uuid) to authenticated;

create function public.rebalance_lists(p_board uuid)
returns void language sql security invoker set search_path = '' as $$
  update public.lists l set position = r.n * 1024
  from (select id, row_number() over (order by position, created_at) as n
        from public.lists where board_id = p_board and archived_at is null) r
  where l.id = r.id;
$$;
revoke all on function public.rebalance_lists(uuid) from public, anon;
grant execute on function public.rebalance_lists(uuid) to authenticated;

-- Realtime for open boards.
alter publication supabase_realtime add table public.lists, public.cards;
