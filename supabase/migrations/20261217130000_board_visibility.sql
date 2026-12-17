-- Board visibility like Trello (owner, 2026-12-17).
--   private   - board members and admins (as before; the default)
--   workspace - everyone in the board's workspace can see and edit it
--   public    - anyone signed in to Rohtrello can see it; only members edit
-- Rohtrello is invite-only, so "public" never means the open internet.
alter table public.boards add column visibility text not null default 'private'
  check (visibility in ('private', 'workspace', 'public'));

create or replace function private.board_open_to_me(p_board uuid, p_for_edit boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.boards b
    where b.id = p_board and (
      (b.visibility = 'workspace' and private.in_workspace(b.workspace_id))
      or (not p_for_edit and b.visibility = 'public'
          and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.suspended_at is null))
    )
  );
$$;

create or replace function private.can_read_board(p_board uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner() or private.board_role(p_board) is not null or private.board_open_to_me(p_board, false);
$$;

create or replace function private.can_edit_board(p_board uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner() or coalesce(private.board_role(p_board) in ('manager', 'editor'), false) or private.board_open_to_me(p_board, true);
$$;

create or replace function public.set_board_visibility(p_board uuid, p_visibility text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_visibility not in ('private', 'workspace', 'public') then
    raise exception 'Pick private, workspace or public.' using errcode = 'P0001';
  end if;
  if not private.can_manage_board(p_board) then
    raise exception 'Only the board''s managers and admins can change who can see it.' using errcode = '42501';
  end if;
  update public.boards set visibility = p_visibility where id = p_board;
end;
$$;
revoke all on function public.set_board_visibility(uuid, text) from public, anon;
grant execute on function public.set_board_visibility(uuid, text) to authenticated;
revoke all on function private.board_open_to_me(uuid, boolean) from public;
grant execute on function private.board_open_to_me(uuid, boolean) to authenticated;
