-- Integrations (2026-12-24): third-party API keys managed by admins in
-- Admin → Integrations, so they can be changed after go-live without a
-- redeploy. Keys are kept encrypted in Supabase Vault; this table only holds
-- which Vault secret, the last 4 characters (for display) and plain options
-- (OpenAI model, email sender). The app reads keys with the service role
-- through integration_secrets(); people (even admins) never get a key back.
-- The server settings (.env / Vercel) stay as a fallback.

create table public.integrations (
  provider    text primary key check (provider in ('openai', 'elevenlabs', 'youtube', 'resend')),
  secret_id   uuid,                                           -- vault.secrets.id
  hint        text check (hint is null or char_length(hint) <= 4),
  options     jsonb not null default '{}'::jsonb,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);
alter table public.integrations enable row level security;
revoke all on public.integrations from anon, authenticated;

create function private.integration_options(p_provider text, p_options jsonb, p_old jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare v jsonb := coalesce(p_old, '{}'::jsonb); m text; f text;
begin
  if p_options is null then return v; end if;
  if p_provider = 'openai' and p_options ? 'model' then
    m := btrim(coalesce(p_options ->> 'model', ''));
    if m = '' then v := v - 'model';
    elsif m !~ '^[A-Za-z0-9._:-]{2,60}$' then raise exception 'That does not look like an OpenAI model name.' using errcode = '22023';
    else v := v || jsonb_build_object('model', m); end if;
  end if;
  if p_provider = 'resend' and p_options ? 'from' then
    f := btrim(coalesce(p_options ->> 'from', ''));
    if f = '' then v := v - 'from';
    elsif f !~ '@' or char_length(f) > 120 then raise exception 'The sender needs an email address, like Rohtrello <digest@mail.your-domain.com>.' using errcode = '22023';
    else v := v || jsonb_build_object('from', f); end if;
  end if;
  return v;
end;
$$;

-- Admin list: what is set, never the keys themselves.
create function public.integration_list() returns table (provider text, has_key boolean, hint text, options jsonb, updated_at timestamptz, updated_by text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only admins can see integrations.' using errcode = '42501'; end if;
  return query
    select i.provider, i.secret_id is not null, i.hint, i.options, i.updated_at, coalesce(nullif(p.name, ''), p.email)
    from public.integrations i left join public.profiles p on p.id = i.updated_by;
end;
$$;

-- Saves a key (blank keeps the current one) and options.
create function public.integration_save(p_provider text, p_key text, p_options jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.integrations; v_key text := btrim(coalesce(p_key, '')); v_id uuid;
begin
  if not private.is_owner() then raise exception 'Only admins can change integrations.' using errcode = '42501'; end if;
  if p_provider not in ('openai', 'elevenlabs', 'youtube', 'resend') then raise exception 'Unknown integration.' using errcode = '22023'; end if;
  if v_key <> '' and (char_length(v_key) < 10 or char_length(v_key) > 500 or v_key ~ '\s') then
    raise exception 'That does not look like an API key (no spaces, 10 to 500 characters).' using errcode = '22023';
  end if;
  select * into v_row from public.integrations where provider = p_provider;
  v_id := v_row.secret_id;
  if v_key <> '' then
    if v_id is not null and exists (select 1 from vault.secrets where id = v_id) then
      perform vault.update_secret(v_id, v_key);
    else
      delete from vault.secrets where name = 'rohtrello_integration_' || p_provider;
      v_id := vault.create_secret(v_key, 'rohtrello_integration_' || p_provider, 'Rohtrello ' || p_provider || ' API key');
    end if;
  end if;
  insert into public.integrations (provider, secret_id, hint, options, updated_by, updated_at)
  values (p_provider, v_id, case when v_key <> '' then right(v_key, 4) else v_row.hint end,
          private.integration_options(p_provider, p_options, v_row.options), (select auth.uid()), now())
  on conflict (provider) do update
    set secret_id = excluded.secret_id, hint = excluded.hint, options = excluded.options,
        updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- Removes the saved key and options (the server setting, if any, is used again).
create function public.integration_remove(p_provider text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not private.is_owner() then raise exception 'Only admins can change integrations.' using errcode = '42501'; end if;
  select secret_id into v_id from public.integrations where provider = p_provider;
  if v_id is not null then delete from vault.secrets where id = v_id; end if;
  delete from public.integrations where provider = p_provider;
end;
$$;

-- For the server only (service role): the keys in clear.
create function public.integration_secrets() returns table (provider text, secret text, options jsonb)
language sql stable security definer set search_path = '' as $$
  select i.provider, d.decrypted_secret, i.options
  from public.integrations i
  left join vault.decrypted_secrets d on d.id = i.secret_id;
$$;

revoke all on function public.integration_list(), public.integration_save(text, text, jsonb), public.integration_remove(text) from public, anon;
grant execute on function public.integration_list(), public.integration_save(text, text, jsonb), public.integration_remove(text) to authenticated;
revoke all on function public.integration_secrets() from public, anon, authenticated;
grant execute on function public.integration_secrets() to service_role;
