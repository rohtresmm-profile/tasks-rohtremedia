-- Rohtrello · phase 4: the video card and the Ready gate
--
-- 1. Frame.io render link: only the two share-link forms seen on 2026-11-30
--    from a real link given by the owner (https://f.io/rAblpNlu):
--      short  https://f.io/<code>                 (302 to the full link)
--      full   https://next.frame.io/share/<uuid>[/view/<uuid>]
--    Other Frame.io link forms are refused until a real example shows them.
-- 2. Published link: a YouTube video link (watch?v=, youtu.be/, shorts/),
--    11-character video id.
-- 3. The chosen title must be one that is filled in.
-- 4. Ready gate (PROJECT_DEVELOPMENT.md section 4): a card can only be in the
--    board's Ready list when it has a chosen title, a chosen thumbnail with its
--    image uploaded, a description, the Frame.io render link and the copyright
--    screenshot. Checked on every insert/update of a card in that list, so
--    neither a move nor a later edit can break it. Thumbnails and the copyright
--    screenshot are uploaded from phase 5; until then nothing can enter Ready.

alter table public.cards drop constraint if exists cards_final_render_url_check;
alter table public.cards add constraint cards_final_render_url_check check (
  final_render_url is null
  or final_render_url ~ '^https://(f\.io/[A-Za-z0-9]{6,16}|next\.frame\.io/share/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(/view/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)$'
);

alter table public.cards drop constraint if exists cards_published_url_check;
alter table public.cards add constraint cards_published_url_check check (
  published_url is null
  or published_url ~ '^https://((www\.|m\.)?youtube\.com/(watch\?v=|shorts/)|youtu\.be/)[A-Za-z0-9_-]{11}$'
);

alter table public.cards add constraint cards_title_chosen_filled check (
  title_chosen is null
  or (title_chosen = 'a' and title_a is not null)
  or (title_chosen = 'b' and title_b is not null)
  or (title_chosen = 'c' and title_c is not null)
);

-- What a card still needs before it may enter Ready (empty array = ready).
create function public.card_missing(p_card uuid)
returns text[] language plpgsql stable security invoker set search_path = '' as $$
declare
  c public.cards;
  missing text[] := '{}';
begin
  select * into c from public.cards where id = p_card;
  if not found then return array['card']; end if;
  return private.card_missing_row(c);
end;
$$;

create function private.card_missing_row(c public.cards)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  missing text[] := '{}';
  thumb_slot public.attach_slot;
begin
  if c.title_chosen is null then missing := missing || 'chosen title'; end if;
  thumb_slot := case c.thumbnail_chosen when 'a' then 'thumb_a' when 'b' then 'thumb_b' when 'c' then 'thumb_c' end;
  if thumb_slot is null or not exists (
    select 1 from public.attachments a
    where a.card_id = c.id and a.slot = thumb_slot and a.is_current and a.deleted_at is null
  ) then missing := missing || 'chosen thumbnail'; end if;
  if coalesce(btrim(c.description), '') = '' then missing := missing || 'description'; end if;
  if c.final_render_url is null then missing := missing || 'Frame.io render link'; end if;
  if not exists (
    select 1 from public.attachments a
    where a.card_id = c.id and a.slot = 'copyright' and a.is_current and a.deleted_at is null
  ) then missing := missing || 'copyright screenshot'; end if;
  return missing;
end;
$$;
revoke all on function private.card_missing_row(public.cards) from public;
grant execute on function private.card_missing_row(public.cards) to authenticated;
revoke all on function public.card_missing(uuid) from public, anon;
grant execute on function public.card_missing(uuid) to authenticated;

create function private.enforce_ready_gate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  missing text[];
begin
  if new.archived_at is not null then return new; end if;
  if not exists (select 1 from public.lists l where l.id = new.list_id and l.kind = 'ready') then
    return new;
  end if;
  missing := private.card_missing_row(new);
  if cardinality(missing) > 0 then
    raise exception 'Not ready to publish yet. Missing: %.', array_to_string(missing, ', ')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_ready_gate() from public;

create trigger cards_ready_gate
  before insert or update on public.cards
  for each row execute function private.enforce_ready_gate();
