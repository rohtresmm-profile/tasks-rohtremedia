-- Rohtrello · board sharing (Trello-style Share dialog)
--
-- 1. board_links: one invite link per board, like Trello's
--    /invite/b/<id>/<token>/<name>. Anyone who already has a Rohtrello login
--    and opens the link can join the board with the link's role (editor or
--    client; never manager). Managers and admins create, change and delete it.
--    The link does NOT create logins: Rohtrello stays invite-only.
-- 2. board_invites: an admin can type a brand-new email in Share. The server
--    makes the usual one-time invite code (login_allowlist) and records the
--    board here; when that person signs up they are added to the board.
--    Server only (secret key), like login_allowlist.

create table public.board_links (
  board_id   uuid primary key references public.boards (id) on delete cascade,
  token      text not null unique check (token ~ '^[A-Za-z0-9]{32}$'),
  role       public.member_role not null default 'editor' check (role in ('editor', 'client')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.board_links enable row level security;
revoke all on public.board_links from anon;
grant select, insert, update, delete on public.board_links to authenticated;
create policy board_links_select on public.board_links for select to authenticated using ((select private.can_manage_board(board_id)));
create policy board_links_insert on public.board_links for insert to authenticated with check ((select private.can_manage_board(board_id)));
create policy board_links_update on public.board_links for update to authenticated
  using ((select private.can_manage_board(board_id))) with check ((select private.can_manage_board(board_id)));
create policy board_links_delete on public.board_links for delete to authenticated using ((select private.can_manage_board(board_id)));

create table public.board_invites (
  email      text not null check (email = lower(email) and email like '%@%'),
  board_id   uuid not null references public.boards (id) on delete cascade,
  role       public.member_role not null default 'editor',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (email, board_id)
);
alter table public.board_invites enable row level security;   -- no policies: server only
revoke all on public.board_invites from anon, authenticated;

-- What a link points to, for the "Join this board?" page. The person opening
-- it is not a member yet, so row-level security would hide the board.
create function public.board_link_info(p_token text)
returns table (board_name text, board_code text, role public.member_role, already_member boolean)
language sql stable security definer set search_path = '' as $$
  select b.name, b.code, l.role,
         (private.is_owner() or exists (
            select 1 from public.board_members m where m.board_id = b.id and m.user_id = (select auth.uid())))
  from public.board_links l
  join public.boards b on b.id = l.board_id
  where l.token = p_token and b.archived_at is null and (select auth.uid()) is not null;
$$;
revoke all on function public.board_link_info(text) from public, anon;
grant execute on function public.board_link_info(text) to authenticated;

-- Join a board with its link. Never lowers a role someone already has.
create function public.join_board_by_link(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_link public.board_links;
  v_code text;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.suspended_at is not null) then
    raise exception 'Your login is suspended.' using errcode = '42501';
  end if;
  select l.* into v_link from public.board_links l
  join public.boards b on b.id = l.board_id
  where l.token = p_token and b.archived_at is null;
  if not found then
    raise exception 'This invite link no longer works. Ask for a new one.' using errcode = 'P0002';
  end if;
  insert into public.board_members (board_id, user_id, role)
  values (v_link.board_id, (select auth.uid()), v_link.role)
  on conflict (board_id, user_id) do nothing;
  if found then
    insert into public.activity (board_id, actor_id, action, data)
    values (v_link.board_id, (select auth.uid()), 'board.join_link', jsonb_build_object('role', v_link.role));
  end if;
  select code into v_code from public.boards where id = v_link.board_id;
  return v_code;
end;
$$;
revoke all on function public.join_board_by_link(text) from public, anon;
grant execute on function public.join_board_by_link(text) to authenticated;
