-- Phase 4.6E: one Trello-style "Attachments" section on the card.
-- card_links now holds any web link (YouTube, Frame.io, anything else), not
-- only Frame.io. The app detects the platform from the address and, for
-- YouTube and Frame.io, fills in the video's real title.
--   kind: video (YouTube watch or Frame.io), short (YouTube Shorts), link (anything else)
-- The final render link (cards.final_render_url) keeps its Frame.io-only rule.

alter table public.card_links drop constraint if exists card_links_url_check;
alter table public.card_links drop constraint if exists card_links_kind_check;
alter table public.card_links drop constraint if exists card_links_title_check;

alter table public.card_links
  add constraint card_links_url_check check (url ~ '^https?://[^[:space:]<>"]+$' and char_length(url) <= 2000),
  add constraint card_links_kind_check check (kind in ('video', 'short', 'link')),
  add constraint card_links_title_check check (char_length(title) <= 300);
