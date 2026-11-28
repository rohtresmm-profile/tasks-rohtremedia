-- RohTre Tasks · Phase 2 · who can read and write what
-- Spec: PROJECT_DEVELOPMENT.md section 2 (roles) and section 8 (security).
--
-- NOT APPLIED until the owner types "apply".
--
-- Plain English:
--   * Not signed in (anon): nothing at all.
--   * Owner (profiles.is_owner, set by hand in the SQL editor): sees and
--     manages every board, list, card and member.
--   * Board roles (board_members.role), per board:
--       manager : read the board; edit lists, cards, files; add or remove
--                 editors and clients (not other managers); rename the board.
--       editor  : read the board; create and edit cards and files.
--       client  : read the board only (approvals come in phase 11).
--   * Nobody sees a board they are not a member of.
--   * People see their own profile and the profiles of people who share a
--     board with them. Only the "name" column of your own profile is editable;
--     nobody can make themselves owner through the API.
--   * Creating logins happens only on the server with the secret key
--     (owner screen), never from the browser.
--   * Activity rows can be added (as yourself) but never changed or deleted.

-- =========================================================== private helpers
-- The private schema is not exposed through the API.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_owner
  );
$$;

create function private.board_role(p_board uuid)
returns public.member_role language sql stable security definer set search_path = '' as $$
  select m.role from public.board_members m
  where m.board_id = p_board and m.user_id = (select auth.uid());
$$;

create function private.can_read_board(p_board uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner() or private.board_role(p_board) is not null;
$$;

create function private.can_edit_board(p_board uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner() or coalesce(private.board_role(p_board) in ('manager', 'editor'), false);
$$;

create function private.can_manage_board(p_board uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner() or coalesce(private.board_role(p_board) = 'manager', false);
$$;

-- May the current user add / change / remove a membership with this role on this board?
-- Owner: any role. Manager: only editors and clients.
create function private.can_set_member(p_board uuid, p_role public.member_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner()
      or (coalesce(private.board_role(p_board) = 'manager', false) and p_role <> 'manager');
$$;

create function private.card_board(p_card uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.board_id from public.cards c where c.id = p_card;
$$;

create function private.shares_board_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.board_members mine
    join public.board_members theirs on theirs.board_id = mine.board_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user
  );
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;

-- =========================================================== profile for every login
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'name', ''), 80))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Logins that already exist (for example the owner's) get a profile now.
insert into public.profiles (id, email)
select u.id, coalesce(u.email, '') from auth.users u
on conflict (id) do nothing;

-- =========================================================== table privileges
-- anon gets nothing. authenticated keeps the defaults except where narrowed.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

revoke insert, update, delete on public.profiles from authenticated;
grant update (name) on public.profiles to authenticated;

revoke update, delete on public.activity from authenticated;

-- =========================================================== policies
-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_owner() or private.shares_board_with(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- boards
create policy boards_select on public.boards for select to authenticated
  using (private.can_read_board(id));
create policy boards_insert on public.boards for insert to authenticated
  with check (private.is_owner());
create policy boards_update on public.boards for update to authenticated
  using (private.can_manage_board(id)) with check (private.can_manage_board(id));
create policy boards_delete on public.boards for delete to authenticated
  using (private.is_owner());

-- board_members
create policy members_select on public.board_members for select to authenticated
  using (private.can_read_board(board_id));
create policy members_insert on public.board_members for insert to authenticated
  with check (private.can_set_member(board_id, role));
create policy members_update on public.board_members for update to authenticated
  using (private.can_set_member(board_id, role)) with check (private.can_set_member(board_id, role));
create policy members_delete on public.board_members for delete to authenticated
  using (private.can_set_member(board_id, role));

-- lists
create policy lists_select on public.lists for select to authenticated
  using (private.can_read_board(board_id));
create policy lists_insert on public.lists for insert to authenticated
  with check (private.can_manage_board(board_id));
create policy lists_update on public.lists for update to authenticated
  using (private.can_manage_board(board_id)) with check (private.can_manage_board(board_id));
create policy lists_delete on public.lists for delete to authenticated
  using (private.can_manage_board(board_id));

-- cards
create policy cards_select on public.cards for select to authenticated
  using (private.can_read_board(board_id));
create policy cards_insert on public.cards for insert to authenticated
  with check (private.can_edit_board(board_id));
create policy cards_update on public.cards for update to authenticated
  using (private.can_edit_board(board_id)) with check (private.can_edit_board(board_id));
create policy cards_delete on public.cards for delete to authenticated
  using (private.can_manage_board(board_id));

-- attachments
create policy attachments_select on public.attachments for select to authenticated
  using (private.can_read_board(private.card_board(card_id)));
create policy attachments_insert on public.attachments for insert to authenticated
  with check (private.can_edit_board(private.card_board(card_id)));
create policy attachments_update on public.attachments for update to authenticated
  using (private.can_edit_board(private.card_board(card_id)))
  with check (private.can_edit_board(private.card_board(card_id)));
create policy attachments_delete on public.attachments for delete to authenticated
  using (private.can_manage_board(private.card_board(card_id)));

-- activity
create policy activity_select on public.activity for select to authenticated
  using (private.can_read_board(board_id));
create policy activity_insert on public.activity for insert to authenticated
  with check (private.can_edit_board(board_id) and actor_id = (select auth.uid()));
