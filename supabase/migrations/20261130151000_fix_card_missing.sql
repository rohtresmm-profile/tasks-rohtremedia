-- Rohtrello · phase 4 fix: `text[] || 'text'` is ambiguous in Postgres;
-- use array_append. Same rules as 20261130150000_video_card.sql.

create or replace function private.card_missing_row(c public.cards)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  missing text[] := '{}';
  thumb_slot public.attach_slot;
begin
  if c.title_chosen is null then missing := array_append(missing, 'chosen title'); end if;
  thumb_slot := case c.thumbnail_chosen when 'a' then 'thumb_a' when 'b' then 'thumb_b' when 'c' then 'thumb_c' end;
  if thumb_slot is null or not exists (
    select 1 from public.attachments a
    where a.card_id = c.id and a.slot = thumb_slot and a.is_current and a.deleted_at is null
  ) then missing := array_append(missing, 'chosen thumbnail'); end if;
  if coalesce(btrim(c.description), '') = '' then missing := array_append(missing, 'description'); end if;
  if c.final_render_url is null then missing := array_append(missing, 'Frame.io render link'); end if;
  if not exists (
    select 1 from public.attachments a
    where a.card_id = c.id and a.slot = 'copyright' and a.is_current and a.deleted_at is null
  ) then missing := array_append(missing, 'copyright screenshot'); end if;
  return missing;
end;
$$;
