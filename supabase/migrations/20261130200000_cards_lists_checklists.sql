-- Rohtrello · phase 4.6: card sections, checklists, list actions
-- Additive only. Nothing existing is dropped or renamed.
--
-- A  lists.color, lists.pinned (list actions menu).
-- B  cards.completed_at (complete tick), cards.is_template (card ⋯ > Make template).
-- C  card_links: the "Videos and Shorts" section. Frame.io share links only
--    (same rule as the final render link: f.io/<code> or
--    next.frame.io/share/<uuid>[/view/<uuid>]); kind = video or short.
--    script_versions: the "Script" section. Scripts are stored as text in the
--    database (a .txt upload is read in the browser), newest = current.
--    Audio files need file storage (phase 5); nothing is added for them here.
-- D  checklists and checklist items (due date, one assignee from the board).

-- ---------------------------------------------------------------- A: lists
alter table public.lists
  add column color  text check (color is null or color in ('green', 'amber', 'orange', 'red', 'violet', 'blue', 'teal', 'lime', 'pink', 'slate')),
  add column pinned boolean not null default false;

-- ---------------------------------------------------------------- B: cards
alter table public.cards
  add column completed_at timestamptz,
  add column is_template  boolean not null default false;

-- ---------------------------------------------------------------- C: videos and shorts
create table public.card_links (
  id         uuid primary key default gen_random_uuid(),
  card_id    uuid not null references public.cards (id) on delete cascade,
  kind       text not null check (kind in ('video', 'short')),
  title      text not null default '' check (char_length(title) <= 120),
  url        text not null check (
    url ~ '^https://(f\.io/[A-Za-z0-9]{6,16}|next\.frame\.io/share/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(/view/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)$'
  ),
  position   double precision not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index card_links_card_idx on public.card_links (card_id, kind, position);
alter table public.card_links enable row level security;
revoke all on public.card_links from anon;
grant select, insert, update, delete on public.card_links to authenticated;
create policy card_links_select on public.card_links for select to authenticated using ((select private.can_read_board(private.card_board(card_id))));
create policy card_links_insert on public.card_links for insert to authenticated with check ((select private.can_edit_board(private.card_board(card_id))));
create policy card_links_update on public.card_links for update to authenticated
  using ((select private.can_edit_board(private.card_board(card_id)))) with check ((select private.can_edit_board(private.card_board(card_id))));
create policy card_links_delete on public.card_links for delete to authenticated using ((select private.can_edit_board(private.card_board(card_id))));

-- ---------------------------------------------------------------- C: script versions
create table public.script_versions (
  id         uuid primary key default gen_random_uuid(),
  card_id    uuid not null references public.cards (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 200000),
  source     text not null check (source in ('paste', 'upload')),
  file_name  text not null default '' check (char_length(file_name) <= 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index script_versions_card_idx on public.script_versions (card_id, created_at desc);
alter table public.script_versions enable row level security;
revoke all on public.script_versions from anon;
grant select, insert, delete on public.script_versions to authenticated;
create policy script_versions_select on public.script_versions for select to authenticated using ((select private.can_read_board(private.card_board(card_id))));
create policy script_versions_insert on public.script_versions for insert to authenticated with check ((select private.can_edit_board(private.card_board(card_id))));
create policy script_versions_delete on public.script_versions for delete to authenticated using ((select private.can_edit_board(private.card_board(card_id))));

-- ---------------------------------------------------------------- D: checklists
create table public.checklists (
  id           uuid primary key default gen_random_uuid(),
  card_id      uuid not null references public.cards (id) on delete cascade,
  title        text not null default 'Checklist' check (char_length(title) between 1 and 120),
  position     double precision not null default 0,
  hide_checked boolean not null default false,
  created_at   timestamptz not null default now()
);
create index checklists_card_idx on public.checklists (card_id, position);
alter table public.checklists enable row level security;
revoke all on public.checklists from anon;
grant select, insert, update, delete on public.checklists to authenticated;
create policy checklists_select on public.checklists for select to authenticated using ((select private.can_read_board(private.card_board(card_id))));
create policy checklists_insert on public.checklists for insert to authenticated with check ((select private.can_edit_board(private.card_board(card_id))));
create policy checklists_update on public.checklists for update to authenticated
  using ((select private.can_edit_board(private.card_board(card_id)))) with check ((select private.can_edit_board(private.card_board(card_id))));
create policy checklists_delete on public.checklists for delete to authenticated using ((select private.can_edit_board(private.card_board(card_id))));

create function private.checklist_card(p_checklist uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select card_id from public.checklists where id = p_checklist;
$$;
revoke all on function private.checklist_card(uuid) from public;
grant execute on function private.checklist_card(uuid) to authenticated;

create table public.checklist_items (
  id           uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists (id) on delete cascade,
  text         text not null check (char_length(text) between 1 and 500),
  done         boolean not null default false,
  position     double precision not null default 0,
  due_at       timestamptz,
  assignee_id  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index checklist_items_list_idx on public.checklist_items (checklist_id, position);
alter table public.checklist_items enable row level security;
revoke all on public.checklist_items from anon;
grant select, insert, update, delete on public.checklist_items to authenticated;
create policy checklist_items_select on public.checklist_items for select to authenticated
  using ((select private.can_read_board(private.card_board(private.checklist_card(checklist_id)))));
create policy checklist_items_insert on public.checklist_items for insert to authenticated
  with check (
    (select private.can_edit_board(private.card_board(private.checklist_card(checklist_id))))
    and (assignee_id is null or private.can_be_on_board(private.card_board(private.checklist_card(checklist_id)), assignee_id))
  );
create policy checklist_items_update on public.checklist_items for update to authenticated
  using ((select private.can_edit_board(private.card_board(private.checklist_card(checklist_id)))))
  with check (
    (select private.can_edit_board(private.card_board(private.checklist_card(checklist_id))))
    and (assignee_id is null or private.can_be_on_board(private.card_board(private.checklist_card(checklist_id)), assignee_id))
  );
create policy checklist_items_delete on public.checklist_items for delete to authenticated
  using ((select private.can_edit_board(private.card_board(private.checklist_card(checklist_id)))));

-- ---------------------------------------------------------------- live updates
alter publication supabase_realtime add table public.checklists, public.checklist_items, public.card_links;
