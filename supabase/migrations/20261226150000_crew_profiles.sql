-- Rohtrello · crew profiles (owner, 2026-12-26)
--
-- What a person tells their team in Settings > Profile. Two tables, because
-- access rules work per row, not per column:
--   profile_details   role, skills, intro, hours, pass colour: people who share
--                     a board with them, and admins
--   profile_contacts  phone: admins, and teammates only when the person shares it
-- Everyone writes only their own rows. Suspended people see nobody's.

create function private.is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.suspended_at is null);
$$;
revoke all on function private.is_active() from public;
grant execute on function private.is_active() to authenticated, service_role;

create table public.profile_details (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  job        text not null default '' check (char_length(job) <= 60),
  skills     text[] not null default '{}' check (cardinality(skills) <= 5 and skills <@ array[
               'research', 'script', 'voice', 'edit', 'motion', 'sound', 'thumbnail', 'titles', 'shorts', 'review', 'publish', 'manage']::text[]),
  about      text not null default '' check (char_length(about) <= 240),
  hours      text not null default '' check (char_length(hours) <= 60),
  color      text not null default 'ink' check (color in ('ink', 'red', 'navy', 'forest', 'plum', 'teal')),
  updated_at timestamptz not null default now()
);
create table public.profile_contacts (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  phone      text not null default '' check (phone ~ '^[0-9+() .-]{0,30}$'),
  shared     boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger profile_details_updated_at  before update on public.profile_details  for each row execute function public.set_updated_at();
create trigger profile_contacts_updated_at before update on public.profile_contacts for each row execute function public.set_updated_at();

alter table public.profile_details  enable row level security;
alter table public.profile_contacts enable row level security;
revoke all on public.profile_details, public.profile_contacts from anon, authenticated;
grant select, insert, update on public.profile_details, public.profile_contacts to authenticated;

create policy profile_details_select on public.profile_details for select to authenticated
  using (private.is_active() and (user_id = (select auth.uid()) or private.is_owner() or private.shares_board_with(user_id)));
create policy profile_details_insert on public.profile_details for insert to authenticated
  with check (private.is_active() and user_id = (select auth.uid()));
create policy profile_details_update on public.profile_details for update to authenticated
  using (private.is_active() and user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy profile_contacts_select on public.profile_contacts for select to authenticated
  using (private.is_active() and (user_id = (select auth.uid()) or private.is_owner() or (shared and private.shares_board_with(user_id))));
create policy profile_contacts_insert on public.profile_contacts for insert to authenticated
  with check (private.is_active() and user_id = (select auth.uid()));
create policy profile_contacts_update on public.profile_contacts for update to authenticated
  using (private.is_active() and user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
