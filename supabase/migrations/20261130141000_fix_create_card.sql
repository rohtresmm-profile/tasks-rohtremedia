-- Rohtrello · phase 3 fix: option_abc values are lower case ('a'), not 'A'.
-- Same function as 20261130140000_boards_phase3.sql otherwise; grants are kept.

create or replace function public.create_card(p_list uuid, p_title text)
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
  values (v_board, p_list, v_num, v_pos, btrim(p_title), 'a', (select auth.uid()))
  returning * into v_card;

  insert into public.activity (board_id, card_id, actor_id, action, data)
  values (v_board, v_card.id, (select auth.uid()), 'card.create',
          jsonb_build_object('list', (select name from public.lists where id = p_list)));
  return v_card;
end;
$$;
