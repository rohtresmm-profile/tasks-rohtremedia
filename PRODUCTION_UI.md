# Rohtrello: Production UI

Status: **P0 to P8 approved by the owner; old style files removed, waiting for the owner's look at the board and cards** (2026-12-26). Branch: `production-ui` (made from
`dev` at commit `6da2c7b`; local only, not pushed).
Each phase starts only after the owner has tested the one before and says go.

What this document is: the research, the inventory of every part of today's
UI, the problems found (with numbers measured from the code), the new design
system, and the rebuild plan in phases. It is the single source of truth for
the new UI; every phase updates it.

---

## 0. Decisions (owner, 2026-12-25)

Owner said "go, yes to all": Q5 snap the 22 font sizes to the 7-step scale
(same fonts); Q6 type check only before commits (`npm run check`), no build,
no tests; Q7 use Floating UI (`@floating-ui/react` 0.27, installed); Q8 old
style files deleted only after the owner OKs the list in each phase. Branch
flow (Q1): `production-ui` → owner approval → `dev` → owner go → `main`.
Light mode only (Q2). Landing copy and images stay (Q4). Use the
ui-ux-pro-max skill for UI decisions. Follow only this document.

## 0b. Progress and handover (read this first when continuing)

| Step | State |
|---|---|
| Branch `production-ui` (from `dev` 6da2c7b), local only | done |
| This document | done (3a4add4) |
| Floating UI installed | done |
| `src/styles/tokens.css` (all --ui-* tokens of section 5), loaded last in `src/app/layout.tsx` | done, no visual change |
| **P0** `src/components/ui/core/`: button, icon-button, tooltip, floating, popup, steps, popover, menu, select, dialog, drawer, tabs, switch; `src/styles/core.css`; test page `/design/components` | built 2026-12-25, type check clean, tested and approved by the owner 2026-12-25 |
| **P1** | built, tested and approved by the owner 2026-12-25 (commit `710ecaf`) |
| **P2** | built 2026-12-25, tested and approved by the owner 2026-12-26 (commit `a9dec2e`, follow-ups to `13d3185`) |
| **P3** | built, tested and approved by the owner 2026-12-26 (commit `aea4cf0`, follow-up `6c31482`) |
| **P4** | built, approved by the owner 2026-12-26 (commit `808a9eb`) |
| **P5** | built, approved by the owner 2026-12-26 (commit `09806f8`, follow-up `d536798`) |
| **P6** | built, approved by the owner 2026-12-26 (commit `68b246d`) |
| **P7** | built, approved by the owner 2026-12-26 (commit `ff3f4af` and follow-ups) |
| **P8** | built, approved by the owner 2026-12-26 (commit `2fb84c5`, follow-up `ca72ad0`). Next: the old style files, only after the owner's OK on the list |

P1 notes (the app frame):
- Styles: `src/styles/shell.css`, classes start with `sh-`. The names `.topbar`, `.sidebar`, `.dock`, `.inbox` stay on the four
  boxes because the old files still set their place in the page (grid, sliding the board aside, printing).
- New shared parts: `Toast`, `OVERLAY_OPEN` (keyboard shortcuts b, c, e, f stay quiet while a new popup is open), `footer` on
  popups, and `media`, `end`, `radio`, `newTab` on `MenuItem`.
- Dock and inbox stay graphite: they re-set the colour names, so shared parts inside turn light by themselves.
- No longer used, **kept until the owner OKs removal**: the old rules for `.sw-*`, `.dk-*`,
  `.side-link`, `.side-board`, `.topbar-search`, `.topbar-create`, `.topbar-menu`, `.ts-*`, `.apps-*`, `.ws-*`, `.cb-pop`,
  `.inbox-head/item/foot`, `.board-toast`, `.menu-pop`. Check each name again before removing it.

- Page changes (2026-12-26): `.sh-top` has its own `view-transition-name`, so the moving page never covers the top bar. Any other bar that
  must stay on top during a page change needs the same (names must be unique on the page). Slides move 20px, less than any page padding.

- Leaving a page (2026-12-26): no × on pages. A page with its own side menu starts it with `SideBack` (`src/components/shell/side-back.tsx`,
  "← Settings"); a detail page uses `Crumbs`. Arrows (back, next, "open this row") never move on hover, only their colour changes; an open/close caret may
  still turn. × is only for popups, panels and the card window. No longer used: `.st-close`.

P2 notes (the board page):
- Styles: `src/styles/board.css`, classes start with `bd-`. Lists, card faces, "Add a card" / "Add another list" forms, background and
  dragging were not touched (board rule). `.board-bar`, `.board-bar-end`, `.board-code`, `.board-client`, `.board-role` keep their names.
- New shared part: `Row` (`core/row.tsx`), a menu row for use inside popovers and steps. New tokens: `--ui-soon*` (due-soon amber).
- List menu: colour, sort and workflow are now second screens inside the menu, so it stays short. Same choices as before.
- Quick edit draws itself in `#ui-overlays`; its popups use `side` + `alignTo` so they all open level with the top of the menu.
- Only the **bar buttons** of Share, Filter, Notifications, Visibility, Automation, Power-Ups and the board menu changed; what they open is P4.
- The card pickers, labels panel, calendar and delete question are shared with the card window.
- `BoardStar` has `bar` for the board bar; without it the home tiles keep today's look until P5.
- No longer used, **kept until the owner OKs removal**: old rules for `.bv-*`, `.la-*`, `.qe-*`, `.pp-*`, `.bp-*`, `.lp-*`, `.dc-*` (not
  `.dc-confirm*`, still used by delete board), `.pm-row/.pm-head`, `.pk-title/.pk-wide/.pk-covers`, `.nb-btn/.nb-badge`, `.bf-btn*/.bf-clear/.bf-count`,
  `.ab-board*/.ab-toast`, `.cdel-pop`, `.board-empty`. Check each name again before removing it.

P3 notes (the card window):
- Styles: `src/styles/card.css`, classes start with `cd-`. Building blocks: `src/components/board/card-parts.tsx` (`Section`, `CardRow`, `RowMenu`,
  `Ask`, `LinkInput`, `AiButton`, `ProviderLogo`, `WithPopup`, `Notify`). Everything listed in a section is a `CardRow`.
- The window is `.cd-layer` (fixed, in the page, not in `#ui-overlays`, so it is there on the first paint and the loading outline hands over without a
  flash). `OVERLAY_OPEN` includes it; `POPUP_OPEN` is only popups, menus and dialogs. It has its own Tab loop, Esc order and close fade.
- "+ Add" and ⋯ are menus whose choices open **inside the same popup** with a back arrow. Labels, "Delete for good?" and custom fields bring their own
  heading: `steps={{ x: { …, bare: true } }}`.
- `IconButton outlined` / `IconLink outlined` = white square with a thin edge, for actions on a row or a window (owner's Attachments look, 2026-12-26).
- The AI button (`AiButton`, `.cd-ai`) keeps its special look on purpose (owner, 2026-12-17).
- The A/B test is a `Dialog`; its drafts live in `AbTestDialog`, which stays mounted. The script reader is a `Dialog` too.
- `CardDetail` (the `/design` sample) still uses the old `.modal`, `.modal-head`, `.modal-grid`, `.modal-main`, `.modal-side`, `.bay*`, `.side-*`, `.dropzone`, `.link-field`, `.textbox`.
- No longer used, **kept until the owner OKs removal**: `.modal-card/-body/-left/-right/-top*/-tool/-list*/-cover-img/-cover-band/-title-row/-label*/-facts`,
  `.card-dock`, `.card-toolbar`, `.card-sticky*`, `.card-chips`, `.chip-*`, `.due-*`, `.gate*`, `.xp*`, `.panel-msg`, `.panel-undo`, `.add-menu*`, `.att-*`, `.fs-*`, `.th-*`, `.ab-*`,
  `.abs*`, `.abd*`, `.ai-*`, `.cl-*`, `.cf-*` (not `.cf-badge*`, `.cf-k`, `.cf-v`: card face), `.fm-*`, `.ref-*`, `.rl-*`, `.link-input`, `.desc-*`, `.reader*`, `.feed*` (not `.feed-link`), `.lchip`,
  `.ap-*` of the Attach popup (not the audio player), `.mm-*`, `.cm-*`, `.rp-*`, `.vo-*` (not `.vo-bar`), `.yt-stat*`, `.pane-*`, `.sk-modal`, `.sk-section`. Check each name again before removing it.

P4 notes (what opens from the board bar):
- Styles: `src/styles/panels.css`, classes start with `bd-`. New shared parts: `CopyField` (`core/copy-field.tsx`), `.ui-tag` (one tag style, replaced `.cd-tag`
  and `.bd-dub-tag`), `Dialog onEsc` (go one screen back inside a window), `useMessage()` (`board/use-message.tsx`: a toast that goes away by itself).
- Every panel opens under its own button. Board menu = `Menu` whose pages are steps; Power-Ups, Notifications, Filter and Visibility = `Popover`; Share and Automation = `Dialog`.
  Power-Ups no longer opens through the board menu (event `rt:open-powerups` is gone). `rt:open-share` still opens Share from the menu.
- Filter now closes on a click outside, like every popup; the chosen filter stays on.
- Nothing on the board uses the old `popover.tsx` / `select.tsx` any more, so the padding bridge in `board.css` was removed. Admin and settings pages still use them (P6).
- No longer used, **kept until the owner OKs removal**: `.drawer*`, `.dm*`, `.swatch*`, `.custom-*`, `.color-pick`, `.angle-pick`, `.vis-*`, `.nb*`, `.bf*`, `.pu-*`, `.dh-*`, `.share*`, `.au*` (check `.auth*`, which is in use),
  `.rp-*`. Check each name again before removing it.

P5 notes (Home, Templates, Archived, Search, Planner; `/account` is only a redirect to Settings):
- Styles: `src/styles/pages.css`, classes start with `pg-`. `.pg` = a normal page (same width as the admin pages), `.pg-split` + `.pg-side` + `.pg-main` = a page with its
  own side menu (same measures as Settings, starts with `SideBack`), `.pg-list` = one box with rows, `.pg-tile` / `.pg-tpl` = board and template tiles.
- New shared part: `SearchField` (`core/search-field.tsx`; `.ui-search` for a form without JavaScript). `BoardStar` is now always an `IconButton`.
- A template opens in a `Dialog`; Archived asks before deleting inside the row (`Ask`) and says results in a toast; the planner's refused move is a toast too.
- `.planner-page` and `.planner` keep their names: the old files place the inbox and the dock around them.
- No longer used, **kept until the owner OKs removal**: `.bh-*`, `.tg*`, `.arch*`, `.as`, `.as-*`, `.planner-*` (not `.planner-page`), `.pn-*`, `.star-btn`, `.empty` (`.lede`, `.page-inner` and `.eyebrow` stay: the design sheet, invite and
  admin pages use them). Check each name again before removing it.

P6 notes (Settings and the admin panel):
- Styles: `src/styles/admin.css`, classes start with `ad-`; the page frame and side menu are the `pg-` ones from P5 (Settings is a `.pg-split` too).
- Building blocks in `src/components/ui/core/`: `setting.tsx` (`Group` = heading + box, `Setting` = words left, control right, `PageHead`, `RoleTag`), `submit.tsx`
  (`Submit` = the button of a server form, with its spinner), `password-field.tsx`. Tables: `.ad-box.ad-scroll > table.ad-table`; `tr data-link` makes the whole row open its first link,
  `td data-over` keeps a button in that row clickable.
- `.admin-head`, `.admin-tabs`, `.admin-tab` keep their names and today's look (gliding red line, page change). The API documentation button keeps `btn-ai-box`. `Crumbs` keeps its old styles.
- Integrations: "Server setting" is a grey tag now (it works, so it is not a warning). Results of a key test stay on the page until the next try.
- `FormDialog` takes the server action and closes when the server has answered.
- No longer used, **kept until the owner OKs removal**: `.st`, `.st-*`, `.prs*`, `.ps`, `.ps-*`, `.ig`, `.ig-*`, `.igt*`, `.dv-*`, `.dev-*`, `.fd*`, `.audit*`, `.stat-*` (old tiles), `.mini-*`, `.todo`, `.quick`, `.person-*`,
  `.facts`, `.people*`, `.secret*`, `.mp*`, `.ar-*`, `.dc-confirm*`, `.fa-switch`, `.flash*`, `.role-pill*`, `.status-ok/-bad/-wait`. Check each name again before removing it.

Old style files removed (owner said yes, 2026-12-26):
- The 8 files (`globals.css`, seven `theme-*.css`, 733 KB) became `src/styles/base.css` (215 KB): only rules whose classes occur in the
  code, in the same order. Checked by script: 2,052 used selectors before and after, identical and in the same order; no variable or
  animation lost. The old files are in Git before this commit. Notes below that name those files describe the time before.

P8 notes (phones and tablets):
- `src/styles/small.css`, loaded last: the frame (`100dvh`, notch and home bar), the side menu that slides over the page up to 1023px
  (`sidebar-toggle.tsx`; a board keeps its gliding column from 761px), touch sizes (`pointer: coarse`), 16px text while typing on phones.
  Each page's own small-screen rules stay at the end of its own file.
- Board bar on phones: two rows that fit (name, view, people; then all icons) instead of the planned ⋯ menu, so nothing is hidden
  behind an extra tap. Only the role, the client name and the gap are left out there.
- Swipeable rows (admin tabs, `.pg-nav`, `.bd-au-side`) scroll to the current item: `reveal()` in `tab-slider.tsx`.
- Board rule kept: cards and lists look the same. On phones only the text while typing a title is 16px, and swipe-snapping pauses
  while a card is dragged.

P7 notes (public pages):
- Styles: `src/styles/public.css`, classes start with `pb-`: sign in, sign up, join a board, API documentation. The docs use the side menu of Settings (`.pg-side`).
- Docs sections are `.pb-page`; `docs-nav.tsx` shows one by setting `data-shown`. Links between sections must stay plain `<a href="#…">` (with the `ui-btn` look where needed): a Next
  `Link` changes the address without telling the page.
- Landing page: same look, copy and motion. Buttons are the shared ones, nothing turns red on hover, and the headline shrinks with the window's height so the buttons fit on a small laptop.
  Its demo board (`.lv-*`) still takes its styles from `theme-creator-red.css`: move those rules into `landing.css` before that file is removed.
- No longer used, **kept until the owner OKs removal**: `.docs*`, `.dn-ico`, `.auth-*`, `.deco-*`, `.step-chip`, `.status-dot`, `.code-input`, `.join*`, `.narrow-page`, `.pw-*`, `.lede`. Check each name again.

Sign-in and sidebar (owner, 2026-12-26, after P7):
- /login and /signup live in `src/app/(auth)/` with one layout (`AuthFrame`): form as a card in the exact middle (owner), our line left of it, turning object right of it (`auth-scene.tsx`, CSS 3D, all sizes from `--u`), one screen, no page scroll.
- "Continue with Google" (`google-sign-in.tsx`): grey until Google is on in Supabase. Setup and code map: docs/setup.md, section 11. This is a new feature, not only UI.
- The main sidebar links are `shell/side-nav.tsx`: one red highlight glides to the opened page, like the dock.

Profile page (owner, 2026-12-26, third version): only things about the person, no activity, numbers or videos. `settings/profile-editor.tsx` + `src/styles/studio.css` (`vs-`):
one sheet (you, what you do, how to reach you) and the crew pass, a studio ID badge that shows the result while you type. Keys and limits: `src/lib/crew.ts`. Data:
`profile_details` (teammates) and `profile_contacts` (phone: admins, teammates only if shared), migration `20261226150000_crew_profiles.sql`. The person card on a board shows it
too. Password and ways to sign in are the tab `security`. `.pg-split::before` paints the side menu's white column down to the end of the page.

Board menu (owner, 2026-12-26): it is called "Menu" (visible heading) and has no Share row; Share has its own button in the bar. The row the keyboard is on is grey, never red.

Scroll bars and loaders (owner, 2026-12-26: one design everywhere, and no bar when a full window has room): the only scroll bar rules are in `core.css`; colours come from
`--ui-scroll` and `--ui-scroll-hover`, set again on dark panels and on the board photo. Never write `scrollbar-width: thin` or `scrollbar-color` elsewhere (Chrome then draws the
system's bar). Loading placeholders take `--ui-wait` / `--ui-wait-shine` from the panel they are in. The top search shows the last 8 opened boards before you type.

Clean-up (owner, 2026-12-26): the unused code files are deleted (old popover, select, submit button, password input, side link, menu closer); the
first plans are in `docs/history/`. Still there on purpose: the old style files (`globals.css`, `theme-*.css`), whose rules are mostly unused; remove
them as one step after P8, checking each class name first.

Dubbing (owner, 2026-12-26, moved forward from P4):
- Dubbing opens in a card over the board (`Dialog`, form left, dubs right, one fixed height) on every board, not on its own page. `src/components/board/dubbing-card.tsx`
  has the content and `useDubbing`; the bar button owns that state, so typed text and the 8-second check of running dubs survive closing it.
- Dubs finish in the background (2026-12-26): `src/lib/dub-worker.ts`, `/api/cron/dubs`, migration `20261226190000_dub_worker.sql`. On localhost the
  server that started a dub watches it, because Supabase cannot reach a computer.
- `/b/CODE?dubbing=1` opens it (notifications use this). `/b/CODE/dubbing` only sends people there. Styles: `bd-dub-*` in `board.css`.
- No longer used, **kept until the owner OKs removal**: old rules for `.db`, `.db-*` in `theme-standard.css`.

Integrations tests (owner, 2026-12-26, moved forward from P6): "Tests" is a list like the services above it; the dubbing test opens in a
`Dialog`. Styles: `ad-*` in the new `src/styles/admin.css` (P6 goes on there). No longer used, **kept until the owner OKs removal**: `.dt`, `.dt-*`.

How the P0 parts work (needed in P1 to P4):
- Opening and closing times come from the tokens through `data-status` in `core.css`, not from
  Floating UI's own style helper, so there is one place to change them.
- Everything that floats is drawn in `#ui-overlays` at the end of the page (`--ui-z-root` 1300, above
  the old layers up to 1200). When the old files are gone it can drop to a small number.
- Popups open below. They go above only when less than 200px (or their own height) is free below.
  If the page can scroll, it scrolls up a little once to make room, as today.
- Esc or one click outside closes only the top one: dropdown list, then popup, then dialog.
- `Popover` takes `trigger`, or today's `anchor` + `onClose`, so a screen can switch by changing its
  import. `Select` has the same props as `src/components/ui/select.tsx`.
- Second screens: `steps={{ copy: { title, content } }}` and `usePopup().go("copy")`.
- Do not mix old and new inside one screen: an old popup treats a click in a new one as "outside" and
  closes, and an old popup opened from a new dialog would sit under it. Move all popups of a screen
  in the same step.

Rules while building: no push/merge/delete without the owner's OK; `dev`
untouched; no feature, database or API change; card face design unchanged;
nothing removed from the UI.

**Board rule (owner, 2026-12-25, applies in every phase):** the board itself keeps today's
design. Do not change the cards on the lists (cover, labels, title, icons, progress, avatar,
colours, sizes), the lists (column shape, width, colour, spacing, header look), the board
background, how the lists sit side by side, or drag and drop. The small buttons that sit on a
list or card (⋯, pencil, "Add a card") keep their look too; only what opens from them changes.
Everything else on the board page changes: the board bar, all popups, menus, panels and the
buttons, dropdowns, tabs and switches inside them. The opened card window changes as well (P3).

## 0c. Original open questions (now answered above)

| # | Question | What I found | My suggestion |
|---|---|---|---|
| Q1 | Which branch is live, and what does "main will remain empty" mean? | `main` is **not empty**: it has an older Rohtrello (last commit `f112b0e`, 187 commits behind `dev`). GitHub's default branch is still `default-theme-rohtrello`. | Live = `main`. Flow: `production-ui` → (your approval) → merge into `dev` → (your go) → `main`. If you meant "main stays untouched until launch", that matches. |
| Q2 | Dark mode? | Owner decision on 2026-12-17: light mode only; dark mode was removed. | Stay light only. The new tokens are built so a dark theme *could* be added later without a rewrite. |
| Q3 | Which screens are "landing" and which are "admin"? | Public: `/` (landing), `/login`, `/signup`, `/developers` (API docs), `/invite/b/...`. Admin: `/admin` (Overview, People, Invites, Boards, Audit log, Developers, Integrations) and their detail pages. | Treat those as listed. Settings (`/settings`) is "app", not admin. |
| Q4 | Landing pages: own copy and images, or reuse? | `/` has its own copy and sections today (`src/app/page.tsx`, `landing.css`). | Keep today's copy and images; only layout, spacing and motion change. |
| Q5 | Typography: "must not change" vs "one consistent content size scale". | Fonts are DM Sans (all text) and Bricolage Grotesque (headings). The code uses **22 different font sizes** (9.5px to 28px, including 12.5, 13.5, 11.5, 14.5, 15.5). | Keep both fonts, weights and the overall look. Snap the in-between sizes to the nearest step of one scale (section 5.3). Visually almost identical. Needs your OK. |
| Q6 | You said "do not run lint, build or tests". | I have been running `npm run check` (type check + unused code) before each commit; it catches broken code before you test. | Allow the type check only (no build, no tests). Your call. |
| Q7 | Popup positioning library. | Today Rohtrello has its own placement code in 2 places (`popover.tsx`, `select.tsx`) plus 7 custom portals. | Use **Floating UI** (open source, MIT, small; the standard library for "never cut off" placement: flip, shift, size to fit). One new dependency. Alternative: keep and harden our own code (more risk of edge cases). |
| Q8 | "Nothing deleted without permission." | The rebuild replaces CSS files and some wrapper markup. Features, text and buttons all stay. | I list every file I plan to retire at the start of each phase and wait for your OK before deleting any. Old files stay in Git history either way. |

---

## 1. UI terms in simple words

| Term | Simple meaning | Rohtrello example |
|---|---|---|
| Design system | The rulebook: every size, colour, gap and motion, written once and reused | This document, section 5 |
| Token | One named value in the rulebook (a size, a colour, a duration) | `--r-box` = 12px corners for boxes |
| Component | A reusable piece of UI | Button, dropdown, popup, card |
| Variant | A version of a component | Red (primary) button, white (secondary) button, danger button |
| Size | The height/scale step of a component | Small 32px, medium 40px button |
| State | How a component looks at a moment | Rest, hover, pressed, focused, disabled, loading, selected |
| Hover | Mouse is over it | Row in a menu turns faint grey |
| Active / pressed | Mouse button is down, or a tap | Button shrinks slightly |
| Focus ring | The outline that shows where the keyboard is | Soft red ring when you press Tab |
| Selected / current | The chosen item | Current page in the left menu |
| Overlay | Anything that floats above the page | Popup, dropdown, dialog, drawer, toast |
| Popover | A small floating box attached to a button | "Add to card" box |
| Menu | A popover that is a list of actions | Board ⋯ menu, list ⋯ menu |
| Dropdown / listbox | A field that opens a list of choices | Role, voice, model pickers |
| Dialog / modal | A box in the centre of the screen; the page behind is dimmed and blocked | Card window, Share board |
| Drawer / sheet | A panel that slides from an edge | Board menu, Power-Ups; on phones popups become bottom sheets |
| Nested popup | A popup opened from inside another popup | Quick edit → Copy card |
| Tooltip | A tiny dark label on hover | The name under the board bar icons |
| Toast | A short message that appears and disappears | "Card link copied" |
| Anchor | The button an overlay is attached to | The "Add" button for "Add to card" |
| Placement / flip / shift / collision | Where an overlay opens; flipping to the other side, sliding along, so it never leaves the screen | Model list opening below vs above its field |
| Layer / z-index | The stacking order of floating things | Dropdown above popup above page |
| Motion | Animation | Fade, slide, grow |
| Duration / easing | How long an animation takes / its speed curve | 160 ms, "ease-out" |
| Enter / exit | Opening and closing animation | Popup fades in, fades out |
| Reduced motion | System setting that asks apps to animate less | Respected everywhere |
| Breakpoint | A screen width where the layout changes | 768px: phone layout |
| Responsive | Layout adapts to the screen size | Lists scroll on phones |
| Spacing scale | The fixed set of gaps used everywhere | 4, 8, 12, 16, 24, 32 px |
| Elevation / shadow | How "high" something floats; bigger shadow = higher | Card < popup < dialog |
| Skeleton | Grey placeholder shapes while loading | Loading dubs |
| Empty state | What a list shows when it has nothing | "No dubs yet" |
| Primitive | The lowest-level shared component everything else is built from | `Button`, `Popover`, `Dialog` |
| Shell | The frame around every page | Top bar, left sidebar, bottom dock |
| Hit area | The clickable size (can be bigger than the icon) | 32px around a 16px icon |
| Specificity / `!important` | CSS fights: which rule wins | Today 445 `!important` |

---

## 2. Research: what makes OpenRouter, Supabase and Claude feel "production"

Copied: the feel and the standards only. Not copied: code, assets, layouts or branding.
Based on the OpenRouter screenshots the owner shared in this project and general
knowledge of those products; no numbers below are claimed to be their exact values.

1. **One scale for everything.** A handful of control heights, a handful of
   corner sizes, one icon size per context. Nothing is "almost the same".
2. **Quiet surfaces.** White boxes, one thin light border, soft shadow only on
   things that float. Colour is used for meaning (primary action, selected,
   status), not decoration.
3. **Hover is subtle and only where you choose.** Rows in menus and lists get a
   faint fill; icons change colour, they do not get a square behind them.
4. **Overlays behave predictably.** One opening style (short fade with a small
   slide from the trigger), one closing style (shorter fade), always fully on
   screen, Esc and click-outside close, focus returns to the button.
5. **Few nested popups.** A second step replaces the content of the same popup
   (with a back arrow) instead of stacking a new popup on top.
6. **Settings as rows.** Name and help on the left, control on the right, thin
   dividers, a footer for Save. (Already started in Rohtrello: Person page,
   Integrations, Profile.)
7. **Fast motion.** Small things in about 0.1 to 0.2 s; panels about 0.2 to
   0.25 s; never bouncy for core UI.
8. **Accessible by default.** Keyboard focus visible, labels on icon buttons,
   real buttons/links, contrast OK.

---

## 3. Inventory of the current UI

### 3.1 Routes (pages)

| Area | Routes |
|---|---|
| Public | `/` landing, `/login`, `/signup`, `/developers` (API docs), `/invite/b/[token]` |
| App | `/boards` (home), `/b/[code]` (board: Board, Table, Timeline, Dashboard views), `/b/[code]/dubbing`, `/planner`, `/templates`, `/archived`, `/search`, `/settings` (11 tabs), `/account`, `/design` (sample preview) |
| Admin | `/admin` Overview, `/admin/users` + `[id]`, `/admin/invites`, `/admin/boards` + `[id]`, `/admin/audit`, `/admin/developers`, `/admin/integrations` + `[provider]` |

### 3.2 Shell
Top bar (menu ☰, apps grid, logo, search, Create, avatar menu), left sidebar
(workspace switcher, Boards, Planner, Templates, Archived, Admin, Your boards;
dock-style on home), bottom dock (Inbox, Planner, Board, Switch boards), Inbox
panel (dark), board switcher, create-board popup, apps switcher, toasts/flash.

### 3.3 Board page
Board bar (name, code chips, view switcher, member avatars, bell, Power-Ups,
Dubbing, Automation, Filter, Star, Visibility, Share, ⋯), lists (head, collapse,
⋯ list actions, composer), cards (cover, labels, title, chips, progress
capsule, quick buttons), Add a card / Add another list composers, quick edit
(title box + action menu + sub-popups), table / timeline / dashboard views.

### 3.4 Card window
Modal with cover, title, toolbar (Add, Labels, Checklist, Members, Attachment,
A/B test), sections (titles A/B/C, thumbnails, description, script,
voice-over, render, copyright, files, references, custom fields, checklist,
dates), right column (comments and activity), dock (Comments, Automations,
Details), and its popovers: Add to card, labels picker (+ create/edit label),
members, dates calendar, attach, cover, move, copy, A/B dialog, voice-over,
delete confirm, script reader.

### 3.5 Overlays found (each is its own mechanism today)

| Overlay | Mechanism | Used by |
|---|---|---|
| `Popover` (shared) | Own placement code, portal | 13 components |
| `Select` (shared dropdown) | Own placement code, portal | 17 components |
| Custom portals | Each with its own positioning | automation center, board filter, board menu (drawer), share dialog, list actions, quick edit, board switcher |
| `<details>` menus | Browser disclosure + CSS | account menu (layout), A/B test, admin developers |
| Modals | `modal-wrap` (card window, ×3), `share-wrap`, `sw-wrap`, `abd-wrap`, `reader`, `qe-wrap` | |
| Drawer | `.drawer` | Board menu, Power-Ups |
| Others | `cb-pop`, `apps-pop`, `nb-pop`, `menu-pop`, `att-confirm` (×5), `secret`, `flash` | |
| Native `<select>` | 1 left | |

### 3.6 Settings and admin
Settings: Profile, Activity, Cards, Notifications, Display, Applications, AI
settings, Workspace settings, Boards, Members, Automations. Admin: as in 3.1.
Partly moved to the OpenRouter-style rows already (Person, Integrations,
Profile).

---

## 4. Inconsistencies found (measured on `dev`, 2026-12-25)

| Area | Measured | Why it hurts |
|---|---|---|
| Stylesheets | **9 CSS files, 10,152 lines**, loaded in layers (`globals` → `theme-rohtre-bold` → `theme-creator-red` → `theme-or` → `theme-unify` → `theme-standard` → `theme-mobile` → `theme-hover`, + `landing`). Each newer file overrides the older. | A fix in one place is overridden elsewhere, which is why "adding something changes the rest". |
| Overrides | **445 `!important`**, one generated patch file (`theme-hover.css`, 147 rules) | Rules fight; behaviour depends on load order. |
| Hover rules | **892 `:hover`** rules | Many different hover looks; some squares on icons. |
| Shadows | **334 different `box-shadow` values** | No clear "height" of surfaces. |
| Colours | **301 different hard-coded colours** | Small mismatches everywhere (greys, reds, tints). |
| Corners | **14 radius sizes** (2, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 99, 999px) | Should be 3 or 4. |
| Font sizes | **22 sizes** (9.5 to 28px) | Text looks slightly different from screen to screen. |
| Heights | 16 different fixed heights for controls (22 to 42px) | Buttons and inputs on one row don't line up. |
| Icon sizes | **12 sizes** (9 to 24px; mostly 14, 15, 16, 18) | Icons look "small and big". |
| Motion | **15 durations** (120 to 900ms), **12 easings** (incl. bouncy springs), **144 keyframe animations** | Every popup opens a bit differently. |
| Layers | **26 different z-index values** (0 to 1200) | Popups can appear under/over the wrong thing. |
| Breakpoints | 10 different screen widths (400 to 1100px) | Layout changes at random sizes. |
| Overlays | 4 positioning systems + ~15 overlay styles (3.5) | Cut-off popups, popups covering their menu, different open/close. |
| Nested popups | Popups opened from popups (quick edit → copy card; card → labels → create label; popup → dropdown) | Covering, clipping, focus confusion. |
| Inline styles | 64 `style={{…}}` in components | Some look not controlled by the theme (some are legit: colours of labels, positions). |

Observed in this project's sessions (owner screenshots): red/pink hovers,
square hover on icons, popups cut off at the bottom/right, dropdowns opening
upwards over the page, two scroll bars inside one popup, tabs broken by a
global rule, a browser-default audio player, page shifting sideways between
tabs, inconsistent back links.

---

## 5. New design system

Fonts and colours stay as today. Everything below is about scale and behaviour.

### 5.1 Colour roles (values = today's)
`brand` (red, today `--brand`), `brand-hover`, `brand-tint` (selected fill),
`fg` / `fg-2` / `fg-3` (text: main, secondary, muted), `surface` (white),
`canvas` (page grey), `line` / `line-strong` (borders), `ok`, `warn`, `bad`
(status). The ~300 hard-coded colours are mapped to these roles. Label colours,
board backgrounds and card covers keep their own palettes.

### 5.2 Spacing (4px grid)
`4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64`. Card/box padding 16 (small)
or 20/24 (page boxes). Gap between rows of a form 16, between sections 24 to 32.

### 5.3 Type scale (same fonts, snapped sizes, Q5)
`12` meta · `13` help/secondary · `14` body/controls · `16` section titles ·
`20` dialog titles · `26` page titles (display font) · `32+` landing only.
Line heights: 1.2 headings, 1.45 UI text, 1.6 long reading text.

### 5.4 Sizes
Controls: `sm 32` (row actions, popup buttons) · `md 36` (toolbars, popup
inputs, menu rows) · `lg 40` (page buttons and inputs) · `xl 48` (landing,
sign-in). Everything on one row shares one height.
Icons: `16` inside buttons and inputs · `18` in menus and navigation ·
`20` page/empty states. One stroke width. Hit area at least 32px (36 on touch).

### 5.5 Corners, borders, shadows
Radii: `6` small chips/tags · `8` controls · `12` boxes, popups, dialogs ·
`full` pills/avatars. Borders: 1px `line` on boxes, `line-strong` on inputs.
Elevation (only for floating things): `e1` card on board, `e2` popover/menu/
dropdown, `e3` dialog/drawer. Three shadows total.

### 5.6 States (one rule per component type)

| Component | Hover | Pressed | Focus (keyboard) | Selected | Disabled |
|---|---|---|---|---|---|
| Primary button (red) | slightly darker red | 97% scale | soft red ring | n/a | faded red, no pointer |
| Secondary button (white) | no colour change | 97% scale | ring | n/a | faded |
| Icon button | **icon turns darker only, no square** | 94% scale | ring | brand colour | faded |
| Menu row / list option | faint grey fill | none | ring inside | black tick + firmer name, no red (owner, 2026-12-26) | faded |
| Nav item (sidebar, settings) | faint grey fill | none | ring | soft red pill | n/a |
| Page rows / tiles / tables | no change (owner, 2026-12-25) | none | ring | n/a | n/a |
| Board card | unchanged (card design stays) | unchanged | ring | n/a | n/a |
| Inputs and dropdowns | border a bit darker | n/a | grey border + soft grey ring (owner, 2026-12-26) | n/a | grey fill |
| Tabs (pill style kept) | text darker | none | ring | white pill | faded |

### 5.7 Motion

| Use | Duration | Easing |
|---|---|---|
| Hover, colour changes | 120 ms | ease |
| Press | 90 ms down, 160 ms back | ease-out |
| Popover / menu / dropdown open | 160 ms (fade + 4px slide from the anchor + 0.98 grow) | `cubic-bezier(0.2, 0.8, 0.2, 1)` |
| Popover close | 110 ms (fade back) | ease-in |
| Dialog / drawer open | 220 ms | same "out" curve |
| Dialog / drawer close | 160 ms | ease-in |
| Page / tab change | 200 ms slide-fade (existing ViewTransition) | same |
| Lists, drag, counters | as today (FLIP, count-up) | |

No bouncy springs on core UI. `prefers-reduced-motion` turns all of it into
instant changes.

### 5.8 Overlay behaviour (one system)
- One `Overlay` family: `Popover`, `Menu`, `Select`, `Dialog`, `Drawer`
  (bottom `Sheet` on phones), `Tooltip`, `Toast`.
- Placement: below the anchor, aligned to its start; flips above, shifts
  sideways and shrinks its height to stay **8px inside the window** at every
  size and zoom (Q7). Long content scrolls inside, one scroll bar only.
- Width: at least the anchor's width for dropdowns; set widths per popover
  (sm 280, md 320, lg 400).
- Nested: a second step **replaces the popup's content** (back arrow + title),
  except dropdown lists opened from fields inside a popup. Quick edit's
  sub-actions open beside its menu, never over it.
- Close: Esc, click outside, ×; focus returns to the anchor; one open
  popover per level.
- Header: small title left, × right, no divider line.

### 5.9 Layers (z-index)
`0` page · `10` sticky bars · `20` docks and side panels · `30` board drag
preview · `40` dialog backdrop · `50` dialogs and drawers · `60` popovers,
menus, dropdowns · `70` dropdowns inside popovers · `80` toasts · `90`
tooltips. (Today: 26 values up to 1200.)

### 5.10 Responsive
Breakpoints: `640` (small phone) · `768` (phone/tablet) · `1024` (small
laptop) · `1280` (desktop). Web first. Below 768: popovers become bottom
sheets, dialogs full-screen, board lists scroll sideways with snap, the board
bar collapses into a ⋯ menu. Tested at 100% zoom on 1366×768, 1536×864 and
1920×1080 (owner uses 125% Windows scaling = 1536 wide).

---

## 6. Architecture of the rebuild

1. **New styles** in a fresh folder (`src/styles/`): `tokens.css` (5.1–5.9),
   `base.css`, `components/*.css` (button, field, overlay, menu, tabs, table,
   switch…), `layout/*.css` (shell, board, pages). Loaded instead of the 9 old
   files. The card face CSS is moved over unchanged (rule 4).
2. **Primitives** in `src/components/ui/`: `Button`, `IconButton`, `Popover`
   (rebuilt on Floating UI, same props so callers barely change), `Menu`,
   `Select` (same props), `Dialog`, `Drawer`, `Tooltip`, `Tabs`, `Switch`.
3. **Same markup and data.** Components keep their logic, server actions,
   state and text. Only class names, wrappers and the overlay pieces change.
4. **No feature changes**, no database, API or server action changes.
5. The 7 custom portals and `<details>` menus move onto the shared overlays.

Risk: this touches almost every screen. Mitigation: phases, each tested by
you; `dev` keeps working as it is; old files kept until you approve deleting
them (Q8).

---

## 7. Rebuild plan (phases, each ends with a report + manual test checklist)

| Phase | Scope |
|---|---|
| P0 Foundation | Tokens, base, primitives (Button, IconButton, Popover, Menu, Select, Dialog, Drawer, Tooltip, Tabs, Switch), z-index layers, motion, reduced-motion. A new component sheet page (replaces nothing; `/design` stays). |
| P1 Shell | Top bar, left sidebar (dock style on home kept), bottom dock, inbox panel, avatar/apps/workspace menus, create board, board switcher, toasts. |
| P2 Board page | Board bar (icons: no squares, tooltips), view switcher, the popups that open from lists and cards (list ⋯ menu, quick edit), table/timeline/dashboard views. Lists and card faces untouched (board rule, section 0b). |
| P3 Card window | Modal, toolbar, every card popover (Add, labels, members, dates, attach, cover, move, copy, A/B, voice-over, delete), sections, comments, dock. Nested popups → in-place steps. |
| P4 Board panels | Board menu and all its pages, Share, Filter, Visibility, Notifications, Power-Ups, Automation center, Dubbing page. |
| P5 App pages | Home (boards), Planner, Templates, Archived, Search, Account. |
| P6 Settings and Admin | All 11 settings tabs and all admin pages. |
| P7 Public pages | Landing, login, signup, developers docs, invite. |
| P8 Responsive | Phone/tablet pass for everything (sheets, full-screen dialogs, board on phones). |

After each phase: point-wise report, manual test checklist, stop and wait.
No push, merge or delete without your explicit permission.

---

## 8. Manual test plan (used in every phase)
- At 100% browser zoom with your Windows scaling (and at 1920×1080): open
  every popup in the phase near all four screen edges; none may be cut off.
- Hover every button/icon/row: icons never get a square; only menu rows and
  navigation get grey; red buttons darken.
- Tab through with the keyboard: focus ring visible, Esc closes, focus
  returns.
- Open → close each popup: same fade in/out everywhere.
- Check the feature still works (save, drag, upload, dub…) on the screens of
  the phase.

---

## 9. Emergent reference
Used only as a second opinion on which screens and states a production board
needs (board, card detail, menus, share, filter, profile, integrations,
dubbing, component sheet; hover/focus/disabled/loading states). None of its
UI, layout, data or tokens is used. Its list of screens matches the inventory
in section 3; it adds the idea of a **living spec + component sheet**, which
this document and the P0 component sheet follow.
