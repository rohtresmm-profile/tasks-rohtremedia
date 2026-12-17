-- Workspaces (owner, 2026-12-17). Boards now live in a workspace:
--   company  - "RohTre Media": every existing board, every invited person.
--   personal - one per person, made automatically ("Personal").
--   team     - any person (admin or member) can create their own.
-- A workspace groups boards; who can open a board is still decided by board
-- membership (admins still see every board). Workspaces are created, renamed
-- and deleted only through the functions below.

create table public.workspaces (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  kind       text not null default 'team' check (kind in ('company', 'team', 'personal')),
  created_by uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index workspaces_one_personal on public.workspaces (created_by) where kind = 'personal';
create unique index workspaces_one_company on public.workspaces (kind) where kind = 'company';

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  added_at     timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

alter table public.boards add column workspace_id uuid references public.workspaces (id) on delete restrict;
create index boards_workspace_idx on public.boards (workspace_id);

-- the company workspace, every existing board and person in it
insert into public.workspaces (name, kind) values ('RohTre Media', 'company');
update public.boards set workspace_id = (select id from public.workspaces where kind = 'company') where workspace_id is null;
insert into public.workspace_members (workspace_id, user_id, role)
select w.id, p.id, case when p.is_owner then 'owner' else 'member' end
from public.workspaces w cross join public.profiles p where w.kind = 'company'
on conflict do nothing;
-- a personal workspace for everyone
insert into public.workspaces (name, kind, created_by) select 'Personal', 'personal', p.id from public.profiles p on conflict do nothing;
insert into public.workspace_members (workspace_id, user_id, role)
select w.id, w.created_by, 'owner' from public.workspaces w where w.kind = 'personal' on conflict do nothing;

-- a board made without a workspace (older code paths) lands in the company workspace
create or replace function private.board_default_workspace() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.workspace_id is null then
    new.workspace_id := (select id from public.workspaces where kind = 'company');
  end if;
  return new;
end;
$$;
create trigger boards_default_workspace before insert on public.boards for each row execute function private.board_default_workspace();
alter table public.boards alter column workspace_id set not null;

-- new people: member of the company workspace + their own personal workspace
create or replace function private.profile_workspaces() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ws uuid;
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  select id, new.id, 'member' from public.workspaces where kind = 'company' on conflict do nothing;
  insert into public.workspaces (name, kind, created_by) values ('Personal', 'personal', new.id) on conflict do nothing returning id into v_ws;
  if v_ws is not null then
    insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, new.id, 'owner') on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger profiles_workspaces after insert on public.profiles for each row execute function private.profile_workspaces();

create or replace function private.in_workspace(p_ws uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members m join public.profiles p on p.id = m.user_id
                 where m.workspace_id = p_ws and m.user_id = (select auth.uid()) and p.suspended_at is null);
$$;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
create policy workspaces_select on public.workspaces for select to authenticated
  using ((select private.in_workspace(id)) or (select private.is_owner()));
create policy workspace_members_select on public.workspace_members for select to authenticated
  using ((select private.in_workspace(workspace_id)) or (select private.is_owner()));
revoke insert, update, delete on public.workspaces, public.workspace_members from authenticated;

-- create / rename / delete (owners of the workspace; admins for any team workspace)
create or replace function public.create_workspace(p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if v_me is null or not exists (select 1 from public.profiles where id = v_me and suspended_at is null) then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if (select count(*) from public.workspaces where created_by = v_me and kind = 'team') >= 20 then
    raise exception 'You already have 20 workspaces.' using errcode = 'P0001';
  end if;
  insert into public.workspaces (name, kind, created_by) values (btrim(p_name), 'team', v_me) returning id into v_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_id, v_me, 'owner');
  return v_id;
end;
$$;

create or replace function public.rename_workspace(p_ws uuid, p_name text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.is_owner() or exists (select 1 from public.workspace_members where workspace_id = p_ws and user_id = (select auth.uid()) and role = 'owner')) then
    raise exception 'Only the workspace owner can rename it.' using errcode = '42501';
  end if;
  update public.workspaces set name = btrim(p_name) where id = p_ws and kind <> 'personal';
end;
$$;

create or replace function public.delete_workspace(p_ws uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspaces where id = p_ws and kind = 'team') then
    raise exception 'Only your own workspaces can be deleted.' using errcode = 'P0001';
  end if;
  if not (private.is_owner() or exists (select 1 from public.workspace_members where workspace_id = p_ws and user_id = (select auth.uid()) and role = 'owner')) then
    raise exception 'Only the workspace owner can delete it.' using errcode = '42501';
  end if;
  if exists (select 1 from public.boards where workspace_id = p_ws) then
    raise exception 'Move or delete its boards first.' using errcode = 'P0001';
  end if;
  delete from public.workspaces where id = p_ws;
end;
$$;

-- member boards now go into a workspace they belong to
drop function if exists public.create_own_board(text, text, text, text);
create or replace function public.create_own_board(p_name text, p_code text, p_client text, p_background text, p_workspace uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if v_me is null or not exists (select 1 from public.profiles p where p.id = v_me and p.suspended_at is null) then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if not private.in_workspace(p_workspace) then
    raise exception 'You are not in that workspace.' using errcode = '42501';
  end if;
  insert into public.boards (name, code, client_name, background, created_by, workspace_id)
  values (p_name, p_code, coalesce(p_client, ''), p_background, v_me, p_workspace)
  returning id into v_id;
  insert into public.board_members (board_id, user_id, role) values (v_id, v_me, 'manager') on conflict (board_id, user_id) do nothing;
  return v_id;
end;
$$;

revoke all on function public.create_workspace(text), public.rename_workspace(uuid, text), public.delete_workspace(uuid),
  public.create_own_board(text, text, text, text, uuid) from public, anon;
grant execute on function public.create_workspace(text), public.rename_workspace(uuid, text), public.delete_workspace(uuid),
  public.create_own_board(text, text, text, text, uuid) to authenticated;
revoke all on function private.in_workspace(uuid), private.board_default_workspace(), private.profile_workspaces() from public;
grant execute on function private.in_workspace(uuid) to authenticated;
