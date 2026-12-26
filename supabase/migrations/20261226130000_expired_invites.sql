-- Rohtrello · expired invites are refused by the database too (owner, 2026-12-26)
--
-- Until now a new login only needed its email on login_allowlist; the website
-- checked the 7 days. With Google sign-in a login is made by Supabase before
-- the website sees it, so the database now checks the date as well.
--   open invite (it still has a code)  -> only until invite_expires_at
--   no code: used by /signup a moment ago, or an email an admin set -> as before
-- Existing logins are not affected: this runs only when a new one is made.
create or replace function private.enforce_login_allowlist()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null
     or not exists (
       select 1 from public.login_allowlist a
       where a.email = lower(new.email)
         and (a.invite_code_hash is null or a.invite_expires_at > now())
     ) then
    raise exception 'Sign-up is closed. Ask the owner for a login.'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
