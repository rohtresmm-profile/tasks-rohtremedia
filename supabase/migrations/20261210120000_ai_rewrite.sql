-- Rohtrello · Phase 8: AI rewrite (2026-12-10).
-- OpenAI reads a card's thumbnails A, B, C and its current script and suggests
-- one title per thumbnail plus a description with hashtags. Each run is kept
-- here so the team sees the latest suggestion on the card; nothing on the card
-- changes until someone presses Use. Rows go with the card.
-- Only the server writes runs (after checking the person may edit the card);
-- anyone who can read the board can see them.

create table public.ai_suggestions (
  id            uuid primary key default gen_random_uuid(),
  card_id       uuid not null references public.cards (id) on delete cascade,
  titles        jsonb not null default '{}'::jsonb,   -- {"a": "...", "b": "...", "c": "..."} for the thumbnails that existed
  description   text not null default '' check (char_length(description) <= 5000),
  hashtags      text[] not null default '{}',
  model         text not null check (char_length(model) between 1 and 80),
  input_tokens  int check (input_tokens is null or input_tokens >= 0),
  output_tokens int check (output_tokens is null or output_tokens >= 0),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index ai_suggestions_card_idx on public.ai_suggestions (card_id, created_at desc);
create index ai_suggestions_user_idx on public.ai_suggestions (created_by, created_at desc);

revoke all on public.ai_suggestions from anon;
grant select, insert on public.ai_suggestions to authenticated;
alter table public.ai_suggestions enable row level security;
create policy ai_suggestions_select on public.ai_suggestions for select to authenticated
  using ((select private.can_read_board(private.card_board(card_id))));
create policy ai_suggestions_insert on public.ai_suggestions for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.can_edit_board(private.card_board(card_id))));
-- no update or delete from the app: runs are a record; they go when the card goes
