-- Rohtrello · phase 4.5B/C/D: board menu, card quick-edit, inbox, planner
-- Additive only. Nothing existing is dropped or renamed.
--
-- B  boards.description, boards.is_template, board labels.
-- C  card labels, card members, cards.due_at, move a card to another board,
--    copy a card (text only, never files, never an expiry date).
-- D  inbox_items: a private quick-capture list per person.
-- Planner uses cards.due_at; nothing else is needed for it.

-- ---------------------------------------------------------------- B: boards
alter table public.boards
  add column description text not null default '' check (char_length(description) <= 2000),
  add column is_template boolean not null default false;

-- ---------------------------------------------------------------- B: labels
create table public.board_labels (
  id         uuid primary key default gen_random_uuid(),
  board_id   uuid not null references public.boards (id) on delete cascade,
  name       text not null default '' check (char_length(name) <= 40),
  color      text not null check (color in ('green', 'amber', 'orange', 'red', 'pink', 'violet', 'blue', 'teal', 'lime', 'slate')),
  position   int  not null default 0,
  created_at timestamptz not null default now()
);
create index board_labels_board_idx on public.board_labels (board_id, position);
alter table public.board_labels enable row level security;
revoke all on public.board_labels from anon;
grant select, insert, update, delete on public.board_labels to authenticated;
create policy board_labels_select on public.board_labels for select to authenticated using ((select private.can_read_board(board_id)));
create policy board_labels_insert on public.board_labels for insert to authenticated with check ((select private.can_edit_board(board_id)));
create policy board_labels_update on public.board_labels for update to authenticated
  using ((select private.can_edit_board(board_id))) with check ((select private.can_edit_board(board_id)));
create policy board_labels_delete on public.board_labels for delete to authenticated using ((select private.can_edit_board(board_id)));

create function private.label_board(p_label uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select board_id from public.board_labels where id = p_label;
$$;
revoke all on function private.label_board(uuid) from public;
grant execute on function private.label_board(uuid) to authenticated;

-- ---------------------------------------------------------------- C: card labels
create table public.card_labels (
  card_id  uuid not null references public.cards (id) on delete cascade,
  label_id uuid not null references public.board_labels (id) on delete cascade,
  primary key (card_id, label_id)
);
create index card_labels_label_idx on public.card_labels (label_id);
alter table public.card_labels enable row level security;
revoke all on public.card_labels from anon;
grant select, insert, delete on public.card_labels to authenticated;
create policy card_labels_select on public.card_labels for select to authenticated
  using ((select private.can_read_board(private.card_board(card_id))));
create policy card_labels_insert on public.card_labels for insert to authenticated
  with check (
    (select private.can_edit_board(private.card_board(card_id)))
    and private.label_board(label_id) = private.card_board(card_id)   -- a label only fits cards of its own board
  );
create policy card_labels_delete on public.card_labels for delete to authenticated
  using ((select private.can_edit_board(private.card_board(card_id))));

-- ---------------------------------------------------------------- C: card members
create function private.can_be_on_board(p_board uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.board_members m where m.board_id = p_board and m.user_id = p_user)
      or exists (select 1 from public.profiles p where p.id = p_user and p.is_owner and p.suspended_at is null);
$$;
revoke all on function private.can_be_on_board(uuid, uuid) from public;
grant execute on function private.can_be_on_board(uuid, uuid) to authenticated;

create table public.card_members (
  card_id  uuid not null references public.cards (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (card_id, user_id)
);
create index card_members_user_idx on public.card_members (user_id);
alter table public.card_members enable row level security;
revoke all on public.card_members from anon;
grant select, insert, delete on public.card_members to authenticated;
create policy card_members_select on public.card_members for select to authenticated
  using ((select private.can_read_board(private.card_board(card_id))));
create policy card_members_insert on public.card_members for insert to authenticated
  with check (
    (select private.can_edit_board(private.card_board(card_id)))
    and private.can_be_on_board(private.card_board(card_id), user_id)   -- only people of that board (or admins)
  );
create policy card_members_delete on public.card_members for delete to authenticated
  using ((select private.can_edit_board(private.card_board(card_id))));

-- ---------------------------------------------------------------- C: due date
alter table public.cards add column due_at timestamptz;
create index cards_due_idx on public.cards (due_at) where due_at is not null and archived_at is null;

-- ---------------------------------------------------------------- C: move a card to another board
-- The card gets the next number of the new board (TFV-042 may become ABC-007),
-- loses labels of the old board and members who are not on the new board.
-- Same rules as moves inside a board: editors may not move into or out of a
-- Done list, and the Ready gate trigger still applies.
create function public.move_card_to_board(p_card uuid, p_list uuid, p_position double precision)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_card public.cards;
  v_from public.lists;
  v_to   public.lists;
  v_num  int;
begin
  if p_position is null or p_position = 'NaN'::double precision or p_position in ('Infinity', '-Infinity') then
    raise exception 'Bad position.' using errcode = '22023';
  end if;
  select * into v_card from public.cards where id = p_card and archived_at is null;
  if not found then raise exception 'That card no longer exists.' using errcode = 'P0002'; end if;
  select * into v_from from public.lists where id = v_card.list_id;
  select * into v_to from public.lists where id = p_list and archived_at is null;
  if not found then raise exception 'That list no longer exists.' using errcode = 'P0002'; end if;
  if not private.can_edit_board(v_card.board_id) or not private.can_edit_board(v_to.board_id) then
    raise exception 'You cannot move cards between these boards.' using errcode = '42501';
  end if;
  if 'done' in (v_from.kind, v_to.kind) and v_from.id <> v_to.id
     and not (private.can_manage_board(v_card.board_id) and private.can_manage_board(v_to.board_id)) then
    raise exception 'Only a manager can move cards into or out of a Done list.' using errcode = '42501';
  end if;

  if v_to.board_id = v_card.board_id then
    update public.cards set list_id = p_list, position = p_position where id = p_card;
    if v_from.id <> v_to.id then
      insert into public.activity (board_id, card_id, actor_id, action, data)
      values (v_card.board_id, p_card, (select auth.uid()), 'card.move', jsonb_build_object('from', v_from.name, 'to', v_to.name));
    end if;
    return v_card.number;
  end if;

  update public.boards set next_card_number = next_card_number + 1
  where id = v_to.board_id returning next_card_number - 1 into v_num;

  delete from public.card_labels where card_id = p_card;
  delete from public.card_members cm
  where cm.card_id = p_card and not private.can_be_on_board(v_to.board_id, cm.user_id);

  update public.cards set board_id = v_to.board_id, list_id = p_list, position = p_position, number = v_num
  where id = p_card;
  update public.activity set board_id = v_to.board_id where card_id = p_card;
  insert into public.activity (board_id, card_id, actor_id, action, data)
  values (v_to.board_id, p_card, (select auth.uid()), 'card.move_board',
          jsonb_build_object('from_board', (select code from public.boards where id = v_card.board_id),
                             'from_number', v_card.number, 'to', v_to.name));
  return v_num;
end;
$$;
revoke all on function public.move_card_to_board(uuid, uuid, double precision) from public, anon;
grant execute on function public.move_card_to_board(uuid, uuid, double precision) to authenticated;

-- ---------------------------------------------------------------- C: copy a card
-- Copies titles, description, script, due date (and labels when it stays on
-- the same board). Never copies files, links, publish state or expiry.
create function public.copy_card(p_card uuid, p_list uuid, p_title text)
returns public.cards language plpgsql security definer set search_path = '' as $$
declare
  v_src  public.cards;
  v_to   public.lists;
  v_num  int;
  v_pos  double precision;
  v_new  public.cards;
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
begin
  select * into v_src from public.cards where id = p_card;
  if not found or not private.can_read_board(v_src.board_id) then
    raise exception 'That card no longer exists.' using errcode = 'P0002';
  end if;
  select * into v_to from public.lists where id = p_list and archived_at is null;
  if not found then raise exception 'That list no longer exists.' using errcode = 'P0002'; end if;
  if not private.can_edit_board(v_to.board_id) then
    raise exception 'You cannot add cards on that board.' using errcode = '42501';
  end if;
  if v_to.kind <> 'normal' then
    raise exception 'Copies start in a normal list, not in Ready or Done.' using errcode = '22023';
  end if;

  update public.boards set next_card_number = next_card_number + 1
  where id = v_to.board_id returning next_card_number - 1 into v_num;
  select coalesce(max(position), 0) + 1024 into v_pos from public.cards where list_id = p_list and archived_at is null;

  insert into public.cards (board_id, list_id, number, position, title_a, title_b, title_c, title_chosen,
                            description, script, due_at, created_by)
  values (v_to.board_id, p_list, v_num, v_pos, coalesce(v_title, v_src.title_a), v_src.title_b, v_src.title_c,
          coalesce(v_src.title_chosen, 'a'), v_src.description, v_src.script, v_src.due_at, (select auth.uid()))
  returning * into v_new;

  if v_to.board_id = v_src.board_id then
    insert into public.card_labels (card_id, label_id) select v_new.id, label_id from public.card_labels where card_id = p_card;
  end if;
  insert into public.activity (board_id, card_id, actor_id, action, data)
  values (v_to.board_id, v_new.id, (select auth.uid()), 'card.copy',
          jsonb_build_object('from_board', (select code from public.boards where id = v_src.board_id), 'from_number', v_src.number));
  return v_new;
end;
$$;
revoke all on function public.copy_card(uuid, uuid, text) from public, anon;
grant execute on function public.copy_card(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------- D: inbox
create table public.inbox_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  created_at  timestamptz not null default now(),
  archived_at timestamptz
);
create index inbox_items_user_idx on public.inbox_items (user_id, created_at desc);
alter table public.inbox_items enable row level security;
revoke all on public.inbox_items from anon;
grant select, insert, update, delete on public.inbox_items to authenticated;
create policy inbox_select on public.inbox_items for select to authenticated using (user_id = (select auth.uid()));
create policy inbox_insert on public.inbox_items for insert to authenticated with check (user_id = (select auth.uid()));
create policy inbox_update on public.inbox_items for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy inbox_delete on public.inbox_items for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- live updates
alter publication supabase_realtime add table public.board_labels, public.card_labels, public.card_members;
