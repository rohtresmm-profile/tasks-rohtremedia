-- Rohtrello · dubs finish in the background (owner 2026-12-26)
--
-- Until now only an open board asked ElevenLabs whether a dub was ready and
-- saved its audio. Now the database checks every minute: when a dub is running
-- it calls Rohtrello's /api/cron/dubs, which saves finished audio (R2) and the
-- person who started it gets the usual 🔔. Nothing is called when no dub runs.
--
-- The address is filled in by the live server itself when a dub is started
-- (https only, so a computer running localhost never registers). The secret is
-- made here and never leaves the database except in that call.

-- While one worker saves a dub's audio, others leave it alone until this time.
alter table public.dubs add column busy_until timestamptz;

create table private.dub_worker (
  one    boolean primary key default true check (one),
  url    text check (url ~ '^https://[^\s/]+$' and char_length(url) <= 200),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
insert into private.dub_worker default values;
alter table private.dub_worker enable row level security;
revoke all on private.dub_worker from public, anon, authenticated;

-- Server only: where Rohtrello is reached.
create function public.dub_worker_register(p_url text) returns void
language sql security definer set search_path = '' as $$
  update private.dub_worker set url = p_url where url is distinct from p_url;
$$;

-- Server only: is this call really from our database?
create function public.dub_worker_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.dub_worker where char_length(p_secret) = 64 and secret = p_secret);
$$;

revoke all on function public.dub_worker_register(text), public.dub_worker_ok(text) from public, anon, authenticated;
grant execute on function public.dub_worker_register(text), public.dub_worker_ok(text) to service_role;

create function private.run_dub_worker() returns void
language plpgsql security definer set search_path = '' as $$
declare w private.dub_worker;
begin
  if not exists (select 1 from public.dubs where status = 'dubbing') then return; end if;
  select * into w from private.dub_worker;
  if w.url is null then return; end if;
  perform net.http_post(
    url := w.url || '/api/cron/dubs',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || w.secret),
    timeout_milliseconds := 10000);
end;
$$;
revoke all on function private.run_dub_worker() from public, anon, authenticated;
select cron.schedule('rohtrello-dub-worker', '* * * * *', $job$select private.run_dub_worker()$job$);
