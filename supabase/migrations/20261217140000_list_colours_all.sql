-- List colours (owner, 2026-12-17): the list menu offers the same 30 colours
-- as labels, but lists only accepted 10 names, so picking most colours failed.
-- Lists now accept every label colour.
alter table public.lists drop constraint if exists lists_color_check;
alter table public.lists add constraint lists_color_check check (color is null or color in (
  'green_dark','amber_dark','orange_dark','red_dark','violet_dark','green','amber','orange','red','violet',
  'green_light','amber_light','orange_light','red_light','violet_light','blue_dark','teal_dark','lime_dark','pink_dark','slate_dark',
  'blue','teal','lime','pink','slate','blue_light','teal_light','lime_light','pink_light','slate_light'));
