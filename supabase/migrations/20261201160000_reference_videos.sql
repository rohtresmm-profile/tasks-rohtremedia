-- Rohtrello · card section "Reference videos" (owner request, 2026-12-01)
-- YouTube links kept apart from Attachments, so references no longer have to
-- be pasted into the description. Stored in card_links with kind 'reference'
-- (same rules, same delete-with-card). The app accepts only YouTube links there.
-- Activity notes the kind so the feed can say "added the reference video ...".

alter table public.card_links drop constraint card_links_kind_check;
alter table public.card_links add constraint card_links_kind_check check (kind in ('video', 'short', 'link', 'reference'));

create or replace function private.log_card_link() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_title text; v_url text; v_kind text;
begin
  if tg_op = 'INSERT' then v_card := new.card_id; v_title := new.title; v_url := new.url; v_kind := new.kind;
  else v_card := old.card_id; v_title := old.title; v_url := old.url; v_kind := old.kind; end if;
  if tg_op = 'INSERT' and private.card_is_new(v_card) then return null; end if;
  perform private.log_card(v_card, case when tg_op = 'INSERT' then 'card.link_add' else 'card.link_remove' end,
    jsonb_build_object('title', left(coalesce(v_title, ''), 100), 'host', private.url_host(v_url), 'kind', v_kind));
  return null;
end;
$$;
