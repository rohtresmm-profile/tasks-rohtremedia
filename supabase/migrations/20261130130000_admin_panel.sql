-- Rohtrello · admin panel
--
-- 1. Suspended people. profiles.suspended_at is set by the admin panel (which
--    also bans the login in Supabase Auth). The access helpers below treat a
--    suspended person as having no role at all, so the database refuses them
--    even while an old access token is still valid (up to one hour).
-- 2. Admin audit log. Every admin action is written here by the server
--    (secret key). Admins can read it; nobody can change or delete it
--    through the API.
--
-- In the database an admin is a profile with is_owner = true (the name used
-- since phase 2). The interface calls this role "Admin".

alter table public.profiles add column suspended_at timestamptz;

-- Same signatures as 20261128130000_access_rules.sql, now ignoring suspended people.
create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_owner and p.suspended_at is null
  );
$$;

create or replace function private.board_role(p_board uuid)
returns public.member_role language sql stable security definer set search_path = '' as $$
  select m.role
  from public.board_members m
  join public.profiles p on p.id = m.user_id
  where m.board_id = p_board and m.user_id = (select auth.uid()) and p.suspended_at is null;
$$;

-- ---------------------------------------------------------------- audit log
create table public.admin_audit (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  actor_id     uuid references public.profiles (id) on delete set null,
  actor_label  text not null default '',          -- kept if the actor is deleted later
  action       text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),   -- e.g. user.suspend
  target_label text not null default '',
  details      jsonb not null default '{}'::jsonb
);
create index admin_audit_at_idx on public.admin_audit (at desc);

alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;
grant select on public.admin_audit to authenticated;
create policy admin_audit_select on public.admin_audit for select to authenticated
  using ((select private.is_owner()));
