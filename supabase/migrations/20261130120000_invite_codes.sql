-- RohTre Tasks · invite codes for the /signup page
--
-- The owner invites a person (email + name). The server makes a one-time
-- code, stores only its SHA-256 hash here, and shows the code once to the
-- owner. The person opens /signup, enters email + code + a password, and the
-- server (secret key) creates the login. The allowlist trigger from
-- 20261128140000_invite_only.sql still refuses any email not listed here.
--
-- The table keeps RLS on with no policies and no grants: only the server's
-- secret key can read or change it.

alter table public.login_allowlist
  add column invited_name      text check (invited_name is null or char_length(invited_name) between 1 and 80),
  add column invite_code_hash  text check (invite_code_hash is null or invite_code_hash ~ '^[0-9a-f]{64}$'),
  add column invite_expires_at timestamptz,
  add column failed_attempts   integer not null default 0 check (failed_attempts >= 0),
  add column claimed_at        timestamptz;

-- A code always has an expiry.
alter table public.login_allowlist
  add constraint invite_code_needs_expiry check (invite_code_hash is null or invite_expires_at is not null);
