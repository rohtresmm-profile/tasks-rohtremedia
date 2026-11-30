-- Rohtrello · board backgrounds
--
-- boards.background holds a short token, never raw CSS:
--   c:#rrggbb                 one colour
--   g:#rrggbb,#rrggbb,<0-360> two-colour gradient and its angle
--   p:<preset-id>             one of our own colour / gradient / pattern presets
--                             (src/lib/board-bg.ts)
-- The app turns the token into CSS. The check below means nothing else can be
-- stored, so a background can never inject styles into the page.
-- null = the default colour picked from the board code.
-- Who may change it: anyone who may update the board (managers and admins),
-- by the existing boards_update policy.

alter table public.boards add column background text
  check (background is null or background ~ '^(c:#[0-9a-f]{6}|g:#[0-9a-f]{6},#[0-9a-f]{6},([0-9]|[1-9][0-9]|[12][0-9][0-9]|3[0-5][0-9]|360)|p:[a-z0-9-]{1,30})$');
