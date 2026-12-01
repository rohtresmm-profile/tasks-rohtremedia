-- Rohtrello · phase 4.7A: labels (owner request, 2026-12-01)
-- Additive only. Nothing is dropped except one CHECK, which is re-added wider.
--
-- 1. board_labels.color: 30 swatches (10 hues x dark / regular / light) plus
--    'none' (Remove color: the label keeps its title and shows in neutral
--    grey). The 10 colours already in use stay valid as the "regular" row.
-- 2. A label needs a title or a colour (never both empty).
-- 3. profiles.label_patterns: per-person colourblind friendly mode (adds a
--    pattern per hue to label colours). Each person may change only their own.
-- Permissions are unchanged: managers and editors manage labels (4.5B rule),
-- clients read only; card labels follow the card's board rules.

-- ---------------------------------------------------------------- 1. palette
alter table public.board_labels drop constraint board_labels_color_check;
alter table public.board_labels add constraint board_labels_color_check check (color in (
  'green_dark',  'green',  'green_light',
  'amber_dark',  'amber',  'amber_light',
  'orange_dark', 'orange', 'orange_light',
  'red_dark',    'red',    'red_light',
  'violet_dark', 'violet', 'violet_light',
  'blue_dark',   'blue',   'blue_light',
  'teal_dark',   'teal',   'teal_light',
  'lime_dark',   'lime',   'lime_light',
  'pink_dark',   'pink',   'pink_light',
  'slate_dark',  'slate',  'slate_light',
  'none'
));

-- ---------------------------------------------------------------- 2. title or colour
alter table public.board_labels add constraint board_labels_title_or_color check (color <> 'none' or char_length(btrim(name)) > 0);

-- ---------------------------------------------------------------- 3. colourblind mode
alter table public.profiles add column label_patterns boolean not null default false;
grant update (label_patterns) on public.profiles to authenticated;   -- row stays limited by profiles_update_self
