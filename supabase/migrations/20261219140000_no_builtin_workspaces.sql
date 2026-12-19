-- Rohtrello: no built-in workspaces (owner, 2026-12-19). The company creates
-- its own workspaces (e.g. "RohTre Media") and adds people to them. New people
-- no longer get the company workspace or a Personal workspace automatically.
-- A board made without a workspace goes into one of its creator's workspaces;
-- with none, the app asks them to create a workspace first.

drop trigger if exists profiles_workspaces on public.profiles;

create or replace function private.board_default_workspace() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.workspace_id is null then
    new.workspace_id := (
      select m.workspace_id from public.workspace_members m join public.workspaces w on w.id = m.workspace_id
      where m.user_id = coalesce(new.created_by, (select auth.uid()))
      order by (m.role = 'owner') desc, w.created_at
      limit 1);
    if new.workspace_id is null then
      raise exception 'Create a workspace first.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
