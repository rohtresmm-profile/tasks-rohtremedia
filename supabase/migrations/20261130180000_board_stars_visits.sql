-- Rohtrello · phase 4.5A: starred and recent boards (per person)
--
-- board_stars:  boards a person starred (shown first in "Switch boards").
-- board_visits: when a person last opened each board (the "Recent" row).
-- Both are private: each person only reads and writes their own rows, and
-- only for boards they can open. Nothing else changes.

create table public.board_stars (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  board_id   uuid not null references public.boards (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, board_id)
);
alter table public.board_stars enable row level security;
revoke all on public.board_stars from anon;
grant select, insert, delete on public.board_stars to authenticated;
create policy board_stars_select on public.board_stars for select to authenticated
  using (user_id = (select auth.uid()));
create policy board_stars_insert on public.board_stars for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.can_read_board(board_id)));
create policy board_stars_delete on public.board_stars for delete to authenticated
  using (user_id = (select auth.uid()));

create table public.board_visits (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  board_id   uuid not null references public.boards (id) on delete cascade,
  visited_at timestamptz not null default now(),
  primary key (user_id, board_id)
);
create index board_visits_recent_idx on public.board_visits (user_id, visited_at desc);
alter table public.board_visits enable row level security;
revoke all on public.board_visits from anon;
grant select, insert, update on public.board_visits to authenticated;
create policy board_visits_select on public.board_visits for select to authenticated
  using (user_id = (select auth.uid()));
create policy board_visits_insert on public.board_visits for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.can_read_board(board_id)));
create policy board_visits_update on public.board_visits for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select private.can_read_board(board_id)));
