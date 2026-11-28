-- RohTre Tasks · Phase 1 · core schema
-- Spec: PROJECT_DEVELOPMENT.md section 7 (data model), section 4 (card rules), section 5 (expiry).
--
-- NOT APPLIED. This file waits for the owner's written "apply".
--
-- Row-level security is switched ON for every table here, with NO policies yet.
-- Until phase 2 adds the policies, nobody can read or write these tables
-- through the API (deny by default). Only the service role and SQL editor can.
--
-- Later phases add: access policies + profile trigger (2), card numbering and
-- moves (3), "Ready to publish" gate (4), expiry job (6), API keys and webhooks (7).

-- ---------------------------------------------------------------- types

create type public.member_role   as enum ('manager', 'editor', 'client');
create type public.list_kind     as enum ('normal', 'ready', 'done');   -- one "ready" and one "done" list per board
create type public.option_abc    as enum ('a', 'b', 'c');
create type public.attach_slot   as enum ('thumb_a', 'thumb_b', 'thumb_c', 'audio', 'copyright', 'to_sort');
create type public.delete_reason as enum ('replaced', 'expired', 'manual');

-- ---------------------------------------------------------------- helpers

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- profiles
-- One row per login (auth.users). The owner flag is set by hand (SQL editor)
-- for the platform owner only.

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 80),
  email       text not null default '',
  is_owner    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- boards
-- One board per client or channel. "code" is the short prefix used in card
-- codes such as TFT-042.

create table public.boards (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 1 and 80),
  code                text not null unique check (code ~ '^[A-Z][A-Z0-9]{1,5}$'),
  client_name         text not null default '' check (char_length(client_name) <= 120),
  card_retention_days int  not null default 15 check (card_retention_days between 1 and 365),
  next_card_number    int  not null default 1 check (next_card_number >= 1),
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz
);

-- ---------------------------------------------------------------- board members

create table public.board_members (
  board_id   uuid not null references public.boards (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.member_role not null,
  added_at   timestamptz not null default now(),
  primary key (board_id, user_id)
);
create index board_members_user_idx on public.board_members (user_id);

-- ---------------------------------------------------------------- lists
-- "position" is a fractional rank: moving a list updates one row.

create table public.lists (
  id          uuid primary key default gen_random_uuid(),
  board_id    uuid not null references public.boards (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  kind        public.list_kind not null default 'normal',
  position    double precision not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, board_id)                 -- lets cards check their list is on the same board
);
create index lists_board_idx on public.lists (board_id, position);
-- at most one "ready" list and one "done" list per board (archived lists excluded)
create unique index lists_one_ready_per_board on public.lists (board_id) where kind = 'ready' and archived_at is null;
create unique index lists_one_done_per_board  on public.lists (board_id) where kind = 'done'  and archived_at is null;

-- ---------------------------------------------------------------- cards
-- One card = one YouTube video. Limits from YouTube (see RESEARCH_REPORT.md sources):
--   title: max 100 characters, no < or >  (verified: https://developers.google.com/youtube/v3/docs/videos)
--   description: max 5,000 characters (help page) and 5,000 bytes (API)
--     (verified: https://support.google.com/youtube/answer/57404 and the API page above)
-- The Frame.io link is only checked for https:// here; the domain and format
-- check is added in phase 4, once real share links are collected.
-- The whole card is deleted 15 days after it enters the Done list (phase 6).

create table public.cards (
  id                uuid primary key default gen_random_uuid(),
  board_id          uuid not null references public.boards (id) on delete cascade,
  list_id           uuid not null,
  number            int  not null check (number >= 1),
  position          double precision not null,

  title_a           text check (title_a is null or (char_length(title_a) between 1 and 100 and title_a !~ '[<>]')),
  title_b           text check (title_b is null or (char_length(title_b) between 1 and 100 and title_b !~ '[<>]')),
  title_c           text check (title_c is null or (char_length(title_c) between 1 and 100 and title_c !~ '[<>]')),
  title_chosen      public.option_abc,
  thumbnail_chosen  public.option_abc,

  description       text check (description is null or (char_length(description) <= 5000 and octet_length(description) <= 5000)),
  script            text check (script is null or char_length(script) <= 200000),
  final_render_url  text check (final_render_url is null or (final_render_url ~ '^https://' and char_length(final_render_url) <= 2000)),
  published_url     text check (published_url is null or (published_url ~ '^https://' and char_length(published_url) <= 2000)),

  done_at           timestamptz,
  expires_at        timestamptz,
  keep_count        int not null default 0 check (keep_count between 0 and 2),

  trello_card_id    text,                       -- set by the phase-10 importer; stops duplicate imports
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  archived_at       timestamptz,

  foreign key (list_id, board_id) references public.lists (id, board_id) on delete restrict,
  unique (board_id, number),
  unique (board_id, trello_card_id),
  check ((done_at is null) = (expires_at is null))
);
create index cards_list_idx    on public.cards (list_id, position);
create index cards_expires_idx on public.cards (expires_at) where expires_at is not null;

-- ---------------------------------------------------------------- attachments
-- Files live in a private Cloudflare R2 bucket (phase 5); this table records them.
-- Size caps (our own, PROJECT_DEVELOPMENT.md section 4):
--   thumbnails and copyright screenshot: JPG/PNG, max 10 MB
--   audio: MP3/WAV/M4A, max 30 MB
--   to_sort (Trello import tray): max 250 MB (Trello Standard per-file limit,
--     verified: https://trello.com/pricing)

create table public.attachments (
  id            uuid primary key default gen_random_uuid(),
  card_id       uuid not null references public.cards (id) on delete cascade,
  slot          public.attach_slot not null,
  storage_key   text not null unique,
  file_name     text not null default '' check (char_length(file_name) <= 255),
  mime          text not null,
  bytes         bigint not null check (bytes > 0),
  width         int check (width is null or width > 0),
  height        int check (height is null or height > 0),
  duration_s    numeric(8,2) check (duration_s is null or duration_s > 0),
  is_current    boolean not null default true,  -- false = the one kept previous audio version
  uploaded_by   uuid references public.profiles (id) on delete set null,
  uploaded_at   timestamptz not null default now(),
  deleted_at    timestamptz,
  delete_reason public.delete_reason,

  check (
    case
      when slot in ('thumb_a', 'thumb_b', 'thumb_c', 'copyright')
        then mime in ('image/jpeg', 'image/png') and bytes <= 10 * 1024 * 1024
      when slot = 'audio'
        then mime in ('audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a') and bytes <= 30 * 1024 * 1024
      else bytes <= 250 * 1024 * 1024
    end
  ),
  check ((deleted_at is null) = (delete_reason is null))
);
create index attachments_card_idx on public.attachments (card_id, slot);
-- one current file per fixed slot on a card (the to_sort tray can hold many)
create unique index attachments_one_current_per_slot
  on public.attachments (card_id, slot)
  where is_current and deleted_at is null and slot <> 'to_sort';

-- ---------------------------------------------------------------- activity
-- Who did what. Card rows go with the card when it is deleted (decided:
-- nothing about an expired card stays).

create table public.activity (
  id         bigint generated always as identity primary key,
  board_id   uuid not null references public.boards (id) on delete cascade,
  card_id    uuid references public.cards (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  action     text not null check (char_length(action) between 1 and 60),
  data       jsonb not null default '{}'::jsonb,
  at         timestamptz not null default now()
);
create index activity_board_idx on public.activity (board_id, at desc);
create index activity_card_idx  on public.activity (card_id, at desc) where card_id is not null;

-- ---------------------------------------------------------------- updated_at triggers

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger boards_updated_at   before update on public.boards   for each row execute function public.set_updated_at();
create trigger lists_updated_at    before update on public.lists    for each row execute function public.set_updated_at();
create trigger cards_updated_at    before update on public.cards    for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- row-level security
-- ON with no policies = deny all through the API until phase 2.

alter table public.profiles      enable row level security;
alter table public.boards        enable row level security;
alter table public.board_members enable row level security;
alter table public.lists         enable row level security;
alter table public.cards         enable row level security;
alter table public.attachments   enable row level security;
alter table public.activity      enable row level security;
