-- Several Frame.io render links per card (owner, 2026-12-18).
-- final_render_url stays the first (main) link, so the "missing" checks,
-- activity log, API and exports keep working. Extra links live in render_extra.

create or replace function private.all_frameio(urls text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(bool_and(
    u ~ '^https://(f\.io/[A-Za-z0-9]{6,16}|next\.frame\.io/share/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(/view/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)$'
  ), true) from unnest(urls) as u;
$$;

alter table public.cards add column if not exists render_extra text[] not null default '{}';
alter table public.cards drop constraint if exists cards_render_extra_check;
alter table public.cards add constraint cards_render_extra_check
  check (cardinality(render_extra) <= 10 and private.all_frameio(render_extra));
