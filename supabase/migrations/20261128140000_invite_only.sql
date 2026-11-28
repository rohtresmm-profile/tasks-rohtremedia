-- RohTre Tasks · Phase 2 · invite-only logins, enforced in the database
--
-- A new login (a row in auth.users) is refused unless its email is on
-- public.login_allowlist. Only the server (secret key) or the SQL editor can
-- add emails there: the owner page adds the email, then creates the login.
-- So even if public sign-up stays switched on in the Auth settings, a
-- stranger cannot create an account. Existing logins are not affected.

create table public.login_allowlist (
  email      text primary key check (email = lower(email) and email like '%@%'),
  added_at   timestamptz not null default now()
);
alter table public.login_allowlist enable row level security;   -- no policies: no API access
revoke all on public.login_allowlist from anon, authenticated;

create function private.enforce_login_allowlist()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null
     or not exists (select 1 from public.login_allowlist a where a.email = lower(new.email)) then
    raise exception 'Sign-up is closed. Ask the owner for a login.'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_login_allowlist() from public;

create trigger enforce_login_allowlist
  before insert on auth.users
  for each row execute function private.enforce_login_allowlist();

-- Logins that already exist count as invited.
insert into public.login_allowlist (email)
select lower(u.email) from auth.users u where u.email is not null
on conflict (email) do nothing;
