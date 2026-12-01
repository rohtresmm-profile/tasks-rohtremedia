# BUILD PROMPT: RohTre Tasks (tasks.rohtremedia.com)

Paste everything below into a **new Claude Code chat** opened in `C:\Agents\tasks-rohtremedia`.

---

You are a senior full-stack engineer. You are building **RohTre Tasks**: a small, Trello-*style* board for RohTre Media's YouTube video production, at tasks.rohtremedia.com.
Before you start, read `RESEARCH_REPORT.md` and `PROJECT_DEVELOPMENT.md` in this folder **completely**. They are the specification. If this prompt and those files disagree, stop and ask me.

## 0. DO NOT TOUCH (read this first, it applies to every phase)

- **Do not open for writing, edit, move or delete** anything outside `C:\Agents\tasks-rohtremedia`, especially:
  - `C:\Agents\rohtre-vault`
  - `C:\Agents\rohtre-media-website`
  - `C:\Agents\rm-feedback-portal`
  - any dashboard or automation folder

  You may **read** `rohtre-vault` for patterns (signed uploads, row-level security tests). Never change it.
- Do not edit `agent_prompt.txt`, `message.txt`, `RESEARCH_REPORT.md`, `PROJECT_DEVELOPMENT.md` or this file, unless I ask.
- **Never touch the Supabase projects of the Vault or the website.** This app gets its **own new** Supabase project: **already created and linked** in this folder ("Tasks-Rohtre-Media", ref `zkxjqtnhgpttdloidgwf`, region ap-northeast-1). The other project on this account (NealGuides-Vault) must never be touched.
- **No lint, build or test runs.** Do not run `npm run lint`, `next build`, `vitest`, `tsc` or similar. I test manually. Starting `npm run dev` is allowed only if I ask.
- **No database changes without my written approval.**
  - You write migration files.
  - You may show `supabase db push --linked --dry-run` output only when I ask.
  - The real `db push` happens only after I type "apply".
- **No deploy, no push, no PR** unless I say so. Commit **only on a branch** (never on `main`).
- **No accounts, no purchases, no paid plans.** You give me click-by-click steps; I create Supabase, Cloudflare R2 and Vercel items myself.
- **No secrets** in code, commits, chat output or `NEXT_PUBLIC_*` variables. Use `.env.local` (git-ignored) and server-side environment variables. Write `.env.example` with names only.
- **No invented facts.** Any limit, price or API detail you rely on must have a `// verified: <official URL>` comment, or be marked `UNVERIFIED` and listed in your phase report.
- Do not use the Trello name, logo, icons, colours or code anywhere in the product.

## 1. What we are building (scope locked)

These are the Trello basics we actually use. Nothing else.

**Scope change (2026-11-30, owner decision, Phase 4.5):** the lock is lifted for board labels, card members, due dates and a Planner (calendar) view, plus a Trello-style shell: bottom dock, Switch boards, Create board panel, board menu, card quick-edit menu and a personal Inbox. Skipped on purpose: Jira, Power-Ups, Stickers, Mirror, Email-to-board, Report abuse, Custom Fields, an automation builder (our API and webhooks replace it), comments, Watch (needs notifications first). Copies and templates copy text and structure only, never media, and never extend an expiry.

| IN scope | OUT of scope (do not build) |
|---|---|
| Boards (one per client or channel) | Comments, @mentions, reactions |
| Lists as stages, reorderable; one list flagged "Done" | Free custom fields, Power-Ups, Stickers, Mirror cards, Email-to-board, Jira items |
| Cards, drag and drop between and within lists, live updates | Checklists, timelines |
| A fixed **YouTube video card** (below) | Storing or playing **video files** (videos live on **Frame.io**; we keep only the link) |
| Inline validation and "Ready to publish" gate | Mobile apps, offline mode |
| Media slots on Cloudflare R2, deleted 15 days after Done | Importing **finished/old** Trello cards (perishable; they stay in Trello) |
| **Trello importer** for active boards, lists and cards (phase 10) | Copying Trello's look, logo, icons or code |
| **Trello-familiar workflow** (same habits: click to open, add card at list bottom, drag, keyboard) with our own look | — |
| **Our own icon set + app icon/favicon** (phase 9) | Stock/AI icon packs used as-is |
| Roles per board; invite-only login | Public sign-up |
| Our own REST API, API keys, signed webhooks | — |
| upload-post and text-to-speech hooks | — |
| "Studio Desk" UI (PROJECT_DEVELOPMENT.md §14), in phase 9 | Any UI styling before phase 9 |

**The video card (fixed sections)**

| Section | Rule |
|---|---|
| Title A / B / C + chosen | Title A is required before leaving the first list. 1–100 characters. No `<` or `>`. *(YouTube limit, see report sources)* |
| Thumbnail A / B / C + chosen | JPG or PNG only. At least 640 px wide. Warn if not 16:9. Maximum 10 MB (our cap). |
| Description | At most 5,000 characters **and** 5,000 bytes |
| Script | Long text with a full-screen reading view, word count and read time |
| Audio (voice-over) | MP3, WAV or M4A. Maximum 30 MB. Shows duration. Replacing keeps 1 previous version. |
| Final render (Frame.io link) | `https://` only. Frame.io domain only. Short or partial links are rejected with: "Paste the full Frame.io share link, otherwise it can't be posted." The exact accepted patterns come from 5 real links I will give you; until then use a domain check and mark the rest `UNVERIFIED`. |
| Copyright-check screenshot | JPG or PNG. Required for "Ready to publish". **Never** exposed to automation as a thumbnail. |

**Gate.** A card cannot enter "Ready to publish" unless all of these are present and valid: chosen title, chosen thumbnail, description, Frame.io link, copyright screenshot.

**Expiry**
- `done_at` is set when a card enters the Done list. Leaving Done clears it.
- Day 12: warning badge.
- A manager can choose "Keep +15 days", at most twice.
- **Day 15: the whole card is deleted permanently** (decided 2026-11-28). This covers all files in R2 (thumbnails, audio, copyright screenshot), every text and link field (titles, description, script, Frame.io link, published URL) and the card's activity rows. Nothing about the card stays.
- The copyright screenshot follows the same 15-day rule (no longer 90 days).
- Delete order: R2 files first, then the database rows. If R2 deletion fails, keep the card and retry on the next run; never leave orphan files.
- Before deletion: a "Download card (ZIP)" button (all files plus a `card.txt` with all text fields) and the day-12 warning.
- Board-level settings stay: boards, lists and members are never auto-deleted.
- An R2 lifecycle rule at **45 days** is the safety net. I set it up in Cloudflare myself; you give me the steps.

## 2. Stack (decided)

- **Next.js** (App Router, TypeScript), Tailwind in phase 9, on **Vercel**
- **Supabase**: Postgres, Auth, row-level security, Realtime, scheduled jobs. A **new** project.
- **Cloudflare R2**: private bucket. Browser uploads go **straight to R2 with presigned PUT URLs**, because of Vercel's 4.5 MB request-body limit. Viewing uses short-lived signed GET links.
- **Frame.io**: link only
- **upload-post**: posting (`POST https://api.upload-post.com/api/upload`; fields `title`, `description`, `video` as a URL, `thumbnail_url`). Verify the details against https://docs.upload-post.com/api/upload-video.md before coding.

Use as few dependencies as possible. Before adding a package, say why in your report.

## 3. How every phase works

1. **Plan:** say in 3 to 6 bullets what you will do in this phase. Then do it.
2. Work only inside this folder, on branch `dev`. For the first phase:
   - run `git init`;
   - then `git checkout -b dev` **before** the first commit;
   - make sure `.gitignore` covers `.env*` (except `.env.example`), `node_modules` and `.next`.
3. At the end of the phase, commit on `dev` with a clear message.
4. **Phase report** (point-wise):
   - what was built
   - files changed
   - decisions made
   - anything `UNVERIFIED`
   - packages added
   - risks or open questions
5. **Manual test checklist:** numbered steps I can follow in the browser or the Supabase dashboard, each with the expected result.
6. **STOP** and wait for my "approved, next phase". Never start the next phase on your own.

## 4. Phases

**Phase 1: Foundation**
- Next.js + TypeScript skeleton; folder layout; `.env.example`.
- Supabase client setup (server and browser).
- Step-by-step guide `docs/setup.md` for me to create the new Supabase project and link it.
- Plain screens only.
- Write the **core migration file** for: profiles, boards, board_members, lists, cards, attachments, activity (from PROJECT_DEVELOPMENT.md §7). **Do not apply it.**

**Phase 2: Login and roles**
- Invite-only email login, no sign-up page.
- Roles: owner, manager, editor (client role prepared, used later).
- Row-level security on every table, keyed by board membership.
- `supabase/tests/rls_test.sql`, in the style of the Vault's test, for me to paste into the SQL editor.
- Owner screen to invite a user and add them to a board.
- Wait for "apply" before any push.

**Phase 3: Boards, lists, cards**
- Create, rename and archive boards.
- Lists: add, rename, reorder; flag one as Done (managers only).
- Cards: create, open, move with drag and drop (fractional positions).
- Realtime updates so other people see moves.
- Activity log rows for create, move and archive.

**Phase 4: The video card and validation**
- All sections from §1 with inline errors in plain words.
- Character and byte counters.
- Title and thumbnail "chosen" pickers.
- Script reading view.
- The "Ready to publish" gate, enforced **in the database or API too**, not only in the UI.
- Slot-completeness count on the card front.

**Phase 4.5: Trello-style board shell (added 2026-11-30, owner request; built)**
- 4.5A: bottom dock (Inbox, Planner, Board, Switch boards), Switch boards overlay (search, Starred, Recent, b key), Create board panel (background, title, code, visibility, template), stars and recent visits.
- 4.5B: board menu drawer: Share, About (description), Visibility, Print/export (JSON, CSV), Star, Change background, Labels, Activity, Archived items (restore, delete for good), Collapse/expand all lists, Copy board, Make template, Close/reopen board.
- 4.5C: card quick-edit (pencil or e): edit title, labels, members, cover (chosen thumbnail), due date, move to any board, copy (text only), copy link, archive.
- 4.5D: private Inbox panel (add, sort, archive, move to a board) and a month Planner of due dates (drag to change the date).
- Rules: copies never include files or expiry dates; Archive keeps a card in the 15-day clean-up; Close hides a board and deletes nothing; expiry (phase 6) deletes permanently after a warning, and the board export is offered first.

**Phase 4.6: Trello-style cards and lists (added 2026-11-30, owner request; built, migration awaiting approval)**
- 4.6A: cards scroll inside each list; card hover buttons (edit, archive) and the C key archives with Undo; card badges (videos, shorts, script, checklist x/y, complete, template); list menu: add card, copy, move (position or another board), pin to the left, 10 colours, sort once (name, due, created), workflow, archive.
- 4.6B: card header with a list dropdown, cover, a ⋯ menu (Join, Move, Copy, Make template, Share link, Archive), a complete tick, and a toolbar (Labels, Checklist, Members, Dates, Videos and Shorts, Audio, Script). No comments, no activity on the card.
- 4.6C: attachments split into three sections. Videos and Shorts: Frame.io links only, never uploads. Audio: MP3 section, uploads switch on in Phase 5. Script: paste or `.txt` upload stored as text; current plus 3 old versions, reader, copy, download, restore.
- 4.6D: checklists with progress, hide checked, reorder, and per item a date, an assignee and a menu (Convert to card below the original with Undo, Delete with Undo).
- 4.6E (owner change): the three sections became one Trello-style Attachments section. Links of any site, detected automatically; YouTube and Frame.io show their logo and real title. Files: .txt scripts now (current + 3 old); images and MP3 with Phase 5. Show more past 4 items. Drag and drop onto the section.
- Skipped on purpose: list automations, list limits, Watch, Jira, Mirror, comments.

**Phase 4.7: labels, custom fields, comments and activity (added 2026-12-01, owner request)**
Owner correction: custom fields and comments are now in scope (the team uses Priority, Editor, Level, Thumbnail Instructions and others every day). The 4.5 "skipped" list no longer includes them.
- 4.7A (built, migration `20261201120000_labels_palette.sql` awaiting approval): Labels popup on the card (search, tick, pencil, Create a new label, Show more labels after 8, colourblind friendly mode); Edit label panel (preview, title, 5 x 6 colour grid of 30 swatches with readable text, Remove colour = no colour shown in neutral grey, Save, Delete); delete asks first and says how many cards use the label, then Undo for 8 seconds; labels on the card front fold into slim bars with one click (kept per browser), more than 4 show "+N"; the board menu Labels view uses the same panel; new boards (not copied from a template) start with Needs Review, Feedback Given, Output Added, Tier A, Tier B, Tier C; the card's due date shows Complete (green), Overdue (red) or Due soon (amber) and opens the calendar. Roles unchanged from 4.5B: managers and editors manage labels, clients read only. Popovers become bottom sheets on phones.
- 4.7B (built, migration `20261201130000_custom_fields.sql` awaiting approval): fields per board, shown on every card. Types: Text (up to 1,000 characters), Dropdown (options with a colour from the label palette), Member (a person on the board, so names never go stale), Date (India time calendar), Checkbox, Number. Managers add, rename, reorder (drag the grip or Alt + arrow keys), and delete fields (confirmation says how many cards have a value; no undo); dropdown options can be added, renamed, recoloured, reordered and deleted (deleting clears it on cards). Suggested fields: Status, Risk, Effort. Per field: Show field on front of card, Required (a reminder on the card, never a block). The type cannot change. Card section: 3 columns (2 on tablets, 1 on phones), saves on blur or change with Saving / Saved. Card front: badges for fields marked "show on front" (dropdowns in their colour). New boards start with Thumbnail Instructions, Priority (High, Medium, Low), Editor (member), Video Context, Intro Motion Graphics, Level (Level 1 to 3); older boards get an "Add the default fields" button. Templates and Copy board copy field definitions, never values. Editors and managers set values; clients read. A card moved to another board drops its values (like labels).
- 4.7C (built, migration `20261201140000_comments_activity.sql` awaiting approval): "Comments and activity" in the card's right column. Comments: plain text with links, Ctrl or Cmd + Enter saves, edit and delete your own, managers may delete any, clients read only; no @mentions yet. Activity is written by database triggers for every card change (titles, description, complete, archive, due date, render and published links, labels, members, checklists and items, links, scripts, files, field values with old and new value); created, moved and copied stay logged by their SQL functions. Hide details: comments only; Show details (the default): comments and every change, like Trello (changed 2026-12-01 after owner testing). Times read "just now" / "4 minutes ago" with the exact time on hover. The board menu Activity uses the same log and wording. Comments and activity are deleted with their card at expiry (warning text says so). Comment counts show on the card front.
- Phase 4 is complete after the 4.7B and 4.7C migrations are applied and tested.
- Card polish (2026-12-01, owner request): an Edit button in the headers of Titles, Description, Final render and Published (read view until Edit); the description editor has plain-text helpers (bulleted and numbered lists, chapter time, link, hashtag, Formatting help) because the text goes to YouTube as is; typed text is kept as a draft in the browser and the header shows "Unsaved changes" until it is saved or discarded; the field manager no longer scrolls sideways and its edit view has draggable options with a colour square and a delete icon, "Add item…", checkboxes and a Delete field link. Priority options: Highest, High, Medium, Low, Lowest, Not sure. Migration `20261201150000_default_fields_comment_cleanup.sql` (applied) gives boards without fields the default set and deletes a comment's activity line with the comment. Deleting anything in the app deletes the row in the database (archive stays reversible on purpose). Then: the description box scrolls inside with a corner handle; when the title scrolls out of view a slim bar (tick, title, + Add menu) slides down at the top of the card column, like Trello; new section "Reference videos" (YouTube links only, real titles, edit, delete with Undo) right after the description, stored in card_links with kind 'reference' (migration `20261201160000_reference_videos.sql`, applied) and not counted as attachments. Then the Trello-like clean-up: toolbar + Add, Labels, Checklist, Members, Attachment (Dates moved into + Add and into a Due date block that is always shown, "Add a due date" until one is set); card code in the top bar; slim cover band; left icon gutter so section titles line up with the card title; Attach popup with Search or paste a link and Recently viewed cards (kept in the browser).
- Speed pass (2026-12-01, owner request): loading placeholders for the boards list, a board and other pages (`loading.tsx`); the card window outline appears the instant a card is clicked and the card hides at once on close; no second `router.refresh()` after server actions that already refresh the page (`revalidatePath` returns the new page in the same response); the board page loads in 3 rounds of parallel queries instead of about 14 one after another (rows of cards are filtered by their card's board with inner joins; the opened card and all its sections come in one query). Judge speed on `npm run build` + `npm start`, not `npm run dev`.

**Phase 6 core: the 15-day rule (built early, 2026-12-01, owner decision)**
- A card is deleted 15 days after it is ticked complete, enters a Done list or is archived (whichever is first); an archived list 15 days after archiving, with its cards. Managers can Keep a card 15 more days, at most twice. An hourly database job (pg_cron) does the deleting; R2 file keys are queued in `storage_deletions` for the Phase 5 worker. Cards show a countdown badge (red in the last 3 days); the card window shows when and why, with Keep; Archived items show the deletion date. Migration `20261201170000_expiry_15_days.sql` (applied).
- Also (2026-12-01): Archived page in the sidebar (all archived cards, archived lists and closed boards you can open, with deletion dates, Restore and Delete); Delete board for admins (board menu, type the code to confirm; migration `20261201180000_delete_board.sql`, applied; files queued for R2); board tiles and sidebar icons animate on hover; "Create new board" opens the Create panel.
- Still to do in Phase 6: the manager's daily digest line on day 12, the R2 lifecycle safety rule (owner sets it in Cloudflare), and "Download card (ZIP)" before expiry.

**Phase 5: Media on R2**
- Step-by-step guide for me to create the R2 bucket, CORS rule and API token.
- Server route that checks role, slot, type and size, then returns a presigned PUT URL (Content-Type locked).
- Confirm route that records the attachment.
- Signed GET links for viewing.
- Replace and delete.
- ZIP download.
- Thumbnail size and audio duration read in the browser.

**Phase 6: 15-day expiry**
- `done_at` and `expires_at` logic; day-12 warning badge with a countdown.
- Keep +15 (at most 2, logged).
- Scheduled daily job: for each expired card, delete its R2 files, then delete the card and its attachment and activity rows. Retry safely if a step fails.
- A daily deletion summary for the owner (counts only, no card content).
- Show me a dry-run list of cards that *would* be deleted before the job is switched on.
- Guide for me to add the 45-day R2 lifecycle rule.
- Test guide: how to fake dates safely on a test card.

**Phase 7: Public API, webhooks and IDs for automation**
- Tables: api_keys (stored hashed, scoped to boards and actions, revocable), webhooks, webhook_deliveries.
- `/api/v1` routes from PROJECT_DEVELOPMENT.md §6, returning typed card JSON.
- HMAC-SHA256 signed webhooks: `card.created`, `card.moved`, `card.ready_to_publish`, `card.published`, `card.expiring`, `card.expired`.
- Retries with backoff; delivery log.
- `docs/api.md` plus an OpenAPI file.
- **Visible IDs (added 2026-11-30, owner request; Trello-style, for n8n and later custom code):**
  - "Copy ID" in the board, list and card menus; a "Developer info" box on boards and cards (board ID, list ID, card ID, card code, created/updated times).
  - The same IDs as data attributes in the page (`data-board-id`, `data-list-id`, `data-card-id`), like Trello's `data-list-id`.
  - Shown to admins (and managers, if the owner agrees); not to editors or clients.
- **Board JSON export (added 2026-11-30):** `/b/{CODE}.json` for a signed-in admin, like Trello's board `.json`: board, lists (IDs, order, type), cards (every field, file slots, list ID, position), members and recent activity, in one document. Same JSON shapes as `/api/v1`.

**Phase 8: Automations**
- upload-post worker triggered by `card.ready_to_publish`:
  - reads the card through our API;
  - sends the chosen title, description, chosen thumbnail (signed URL) and video URL;
  - marks the card published.
  - **Dry-run mode by default**: logs what it would send, posts nothing until I switch it on.
- Text-to-speech endpoint that writes into the audio slot.
- Open question to raise in this phase: can upload-post fetch the video from a Frame.io share link? If not, stop and ask me.

**Phase 9: UI, "Studio Desk"**
- Apply PROJECT_DEVELOPMENT.md §14 exactly:
  - paper and ink palette;
  - RohTre red only for live, error and primary states;
  - grotesk + monospace type (check font licences first);
  - slate-style cards with slot dots and a `D-03` expiry;
  - an edit-bay card detail with a slot rail;
  - thumbnails shown as a contact sheet;
  - 1 px list dividers;
  - keyboard shortcuts N, E, arrow keys and `/`.
- Responsive layout.
- Daily digest email to managers. Propose the provider and verify its pricing; do not sign up.
- **Trello-familiar interactions** (same habits, our own look): "+ Add a card" at the bottom of each list; click a card to open it as an overlay; drag cards and lists; quick-edit the title inline; archive instead of delete; board switcher in the top bar. Editors coming from Trello must feel at home on day 1.
- **Custom icons** (hand-drawn SVG, ours, not copied):
  - App icon / favicon / PWA icon: a RohTre "slate" mark (clapperboard-style tab + R), in ink and RohTre red; sizes 16, 32, 180, 192, 512 px; also a monochrome version.
  - About 16 interface icons on one 20 px grid, 1.5 px stroke, square-ish ends: board, list, card, title, thumbnail, description, script, audio, Frame.io link, copyright check, done, expiry clock, keep, download ZIP, API key, webhook.
  - Put them in `src/icons/` as React SVG components, plus a preview page `/dev/icons` for me to review. Do not use Trello's or any other product's icons.
- **Avoid the AI-generated look** listed in §14.5.

**Phase 10: Trello importer (read-only on Trello)**
- Source: the Trello REST API with a **read-only** key and token that I create (guide in `docs/trello-import.md`), or a board JSON export file. **Never write, move, archive or delete anything in Trello.**
- Import **one board at a time**, chosen by me, as a **dry run first** that shows what it would create, then a real run only after I type "import".
- Map: Trello board → board; lists → lists (I mark the Done list); open cards → cards; card name → Title A; card description → Description; links in the description or attachments that point to Frame.io → Final render.
- Attachments: download each one (respect the Trello API rate limits: 100 requests per 10 seconds per token, verified in the report) and upload it to R2 into a **"To sort" tray** on the card. Trello attachments have no type, so the importer **suggests** a slot (image → thumbnail, audio → audio, image with "copyright" in its name → copyright) but **an editor confirms** each one. Never auto-assign a thumbnail.
- Skip archived cards and cards in the Done list by default (they are perishable); a checkbox can include them.
- Re-running the import must not duplicate cards (store the Trello card ID).
- Import report: cards created, attachments moved, anything skipped, and why.
- Trello attachment download details (auth header, size) must be checked against Trello's official docs and marked `UNVERIFIED` if not confirmed.

**Phase 11: Pilot and gradual move**
- Import one internal pilot board (for example TFV Gaming) and run it **next to Trello**.
- One-page editor guide `docs/editor-guide.md`.
- Pilot checklist matching the success criteria in PROJECT_DEVELOPMENT.md §11.
- Client-role screens: view their own board and approve title and thumbnail.
- Steps for moving one client at a time, and a **seat checklist**: after each board moves, which Trello members can be removed or turned into free single-board guests.
- **Trello stays live** until I decide otherwise.
- Deploy steps for Vercel and the `tasks.rohtremedia.com` DNS record, as **instructions only**; I do them.

## 5. Defaults (until I change them)

- Retention: **whole card deleted 15 days after Done** (files, text and links). Safety net 45 days on R2.
- Timer start: entering the Done list.
- Clients log in only from phase 11.
- Expected scale: about 8 users, about 6 boards, about 60 cards a month, about 25 MB of media per card.

Start with **Phase 1** only. Then report, give the checklist, and **STOP**.
