# Rohtrello UI standard

One theme for the whole product. Every new page, popup, panel or component
follows this, and any UI change is checked against it before it is done.
The tokens live in `src/app/theme-standard.css` (loaded last). Use the
tokens, never raw pixel sizes.

## Theme

- Light mode only. Brand red `--brand` on white surfaces, grey page background.
- Fonts: Bricolage Grotesque for headings, DM Sans for everything else.
- No glow or lift on buttons or cards. Motion follows the Motion section below
  (owner's 13 motions, 2026-12-24); colour fades stay 120–160 ms.

## Sizes

| Token | Size | Use |
|---|---|---|
| `--ctl-sm` | 32px | `.btn-sm`, icon buttons, row actions (Save / Remove / Manage), buttons inside popups, back buttons |
| `--ctl-bar` | 36px | toolbar buttons (board bar, card toolbar, modal tools), inputs and menu rows inside popups |
| `--ctl-md` | 40px | default `.btn`, page inputs, dropdowns, form buttons |
| `--ctl-lg` | 48px | sign-in and landing page only |

Radii: `--r-ctl` 8px for buttons, inputs, dropdowns, icon buttons, menu rows;
`--r-box` 12px for cards, panels, popups, dialogs, tables; `--r-pill` for
tags, counts and avatars.

## Buttons

| Kind | Class | Look | Hover |
|---|---|---|---|
| Primary (the main action of a form or section) | `.btn-primary` | red fill, white text | darker red; disabled = soft red, never grey |
| Secondary | `.btn-light` (`.btn-dark`, `.btn-outline`, `.btn-warn` look the same) | white, 1px light edge, dark text | light grey fill; the edge stays light, never dark |
| Risky secondary (Remove, Archive, Suspend) | `.btn-light` + red text (`.adm-remove`, `.adm-archive`) | white, red text | light red fill, red edge |
| Final delete | `.btn-danger` | red fill | darker red |
| Icon button | `.icon-btn` | white square, light edge, grey icon (in panels/cards) | light grey; delete/remove icons go light red |
| Text button | `.btn-text-plain` | no box | colour only |

- One primary button per section, placed at the bottom right of a form
  (Cancel before it, on its left).
- Buttons in the same row have the same height.
- Focus: one 3px light red ring (`--std-ring`); no dark outlines.

## Inputs

- Page inputs and dropdowns: `--ctl-md` high, `--r-ctl`, 1px light edge.
- Inside popups: `--ctl-bar` high.
- Focus: red edge + `--std-ring`. Never a dark border, never two rings.
- Disabled primary submit = soft red (`--std-primary-off`).

## Cards and panels

- White, `--r-box`, a 1px light edge (`box-shadow: 0 0 0 1px var(--std-line)`),
  no heavy shadow. Danger panels: light red edge, dark title.
- Padding 20–24px. Gap between cards 14–16px.
- Header: title (h2/h3) + one grey line of help text under it.
- Stat or fact boxes: white with a light edge, label grey 12px on top,
  value 15px semibold below.
- Clickable cards/rows: hover = faint red tint (`--std-tint-faint`) and a
  light red edge; no lift, no black outline.

## Menus, popups and lists

- Popup: white, `--r-box`, header with title + close ✕, opens up when there
  is no room below (Popover handles it).
- Every menu row: hover = light red fill (`--std-tint`) with red text and
  icon. Picked row = same light red with a red ✓.
- Danger rows (Delete): red text, light red hover.
- Tables: grey 12px headers, rows with a faint red tint on hover.

## Sidebars

- Only the home/app sidebar uses the dock style (icons in squares, solid
  red active row).
- Every other sidebar (Settings, API docs, admin sections): plain line
  icons, grey section names, very light grey hover, the open item on a
  light red tint with red text and icon. Trees use a thin guide line.

## Tags and status

- Pills (`--r-pill`): green for good (Active, On, Complete), light red for
  problems (Suspended, Problem, None), grey for neutral.

## Checklist for any UI change

1. Uses the tokens above (no new heights, radii or colours).
2. Buttons: right kind, right size, same height as their neighbours.
3. Hover, focus and disabled states match this page.
4. Cards/panels: white, 12px, light edge, even padding and gaps.
5. Light mode only; no glow or lift; motion only as in the Motion section.
6. Looks like the rest of Rohtrello next to an existing page.
7. Motion: the 13 motions where they fit (see Motion below), all interruptible.
8. Typography: the 5 rules (see Typography below).
9. Speed: skeletons not spinners, image space held, blur-up, optimistic toggles (see Perceived speed below).

## Phone layout

- Phone styles live only in `src/app/theme-mobile.css`, inside `@media (max-width: 760px)` (the app's single phone breakpoint). Desktop must never change.
- Popups open as bottom sheets; the card opens full screen; side menus (settings, docs, automation, template categories) become one swipeable chip row.
- Board: one list per screen, swipe sideways. Planner: a list of days that have cards.
- Wide tables scroll sideways inside their card; nothing may push the page wider than the phone.
- Touch targets at least `--ctl-md` (40px); inputs use 16px text so iOS does not zoom.
- Phone-only elements use the `only-phone` class (hidden on desktop).
- Check every new page at 360px and 390px wide.

## Hover and current rows (menus, popups, side menus)

- Hover or keyboard focus: light red row (`--std-tint`), red text and icon.
- Current or selected: red text and icon, semibold, no fill (bordered card rows keep their white card and get a red border). Never the same look as hover.
- Applies to every popup row and every side menu (settings, API docs, automation) but not the home sidebar. The shared rule lives at the end of `theme-standard.css`; add new row classes to its selector list.

## Motion (2026-12-24)

Same design, it just feels better. Everything respects "reduce motion" and is
interruptible (a new action starts from where the old one is).

| # | Motion | Where it lives |
|---|---|---|
| 01 | Button press: shrink to 96 %, spring back | Automatic for every `.btn`, `.bar-btn`, `.icon-btn`… (`src/components/motion.tsx`) |
| 02 | Tab indicator slides to the new tab | `src/components/tab-slider.tsx` (add new tab bars to its BARS list) |
| 03 | Numbers count to their new value | `<CountUp value>` (`src/components/ui/count-up.tsx`) |
| 04 | Card window grows out of the clicked card | `src/lib/card-motion.ts` |
| 05 | Magnetic: main red buttons lean toward the mouse | `.btn-primary` (not `.btn-sm`), Create, or `data-magnetic` |
| 06 | Spotlight under the mouse | Board tiles, board cards, template and dashboard tiles, admin stats (`motion.tsx` + CSS) |
| 07 | Icon morphing | `<MorphIcon on off onIcon>` (copy → tick, star) |
| 08 | Icon labels: the name shows as a small label under the icon on hover/focus (button keeps its size, nothing moves) | `.bar-btn-x` + `<span class="xb">Label</span>` |
| 09 | Slide direction: forward from the right, back from the left | `transitionTypes={["nav-forward"]}` / `["nav-back"]` on links; `<SlideSwap k>` for in-page tabs |
| 10 | Animated sorting: rows glide to their new place | `useFlip` (`src/lib/use-drag-sort.ts`); board cards in `live-board.tsx` |
| 11 | Drag and drop: others make room while dragging | Board (hello-pangea/dnd), `useDragSort` for short lists |
| 12 | Interruptible animations | Use transitions or Web Animations that start from the current state; no fixed-length keyframes for toggles |
| 13 | Animated undo: leaves, comes back to the same spot | `foldOut` / `foldIn` (`src/lib/card-motion.ts`) |

## Typography (2026-12-24)

Same font everywhere; five rules (tokens at the end of `theme-standard.css`):

1. Hierarchy: page title > section title > body > supporting text > small labels, by size and weight.
2. Line height: `--lh-tight` 1.15 page titles, `--lh-head` 1.25 section titles, `--lh-snug` 1.35 small headings and card titles, body 1.55, `--lh-read` 1.65 long text (descriptions, comments, docs).
3. Letter spacing: `--ls-display` -0.03em big titles, `--ls-head` -0.02em section titles, natural for small headings and body, `--ls-label` 0.06em for every small uppercase label.
4. Contrast: `--fg` for what matters, `--fg-2` for supporting text, `--fg-3` for hints and meta; nothing lighter for text.
5. Proximity: a heading sits 4px above its own help text; groups are separated by space, not extra borders.

## Perceived speed (2026-12-24)

- Loading lists show `<SkeletonRows>` (grey rows shaped like the content), never a spinner with "Loading…".
- Images sit in frames that already hold their size (aspect-ratio or fixed size); new image spots must too. Loading images blur in (add the frame to BLUR in `motion.tsx`).
- Buttons press at once; a button spinner appears only if the action takes longer than 320 ms.
- Toggles (labels, members, ticks, star, complete) change on screen first and flip back if the server says no.
- After an action, refresh the data (router.refresh / realtime), never reload the whole page.


## Hover colour (owner, 2026-12-25)

No red hover anywhere. Rows, menu items, tiles and light buttons hover with a
faint neutral grey (`--std-row-hover` / `--std-row-hover-2`), text stays its
normal colour and the edge stays the same light line. No dark outline, lift or
shadow on hover. Red is only for things that are red at rest (primary and
danger buttons) and for the keyboard focus ring of buttons and links. A box
you type in, an open dropdown and the picked row in a dropdown are grey too
(owner, 2026-12-26): grey edge and ring, and a black tick with a firmer name. Old red hover rules are
neutralised by `src/app/theme-hover.css`, generated by
`node scripts/neutral-hover.mjs`: re-run it after adding hover styles.
Dropdown hints must fit on one line (keep them short; no cut-off text).
