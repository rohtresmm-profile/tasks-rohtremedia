# RohTre Tasks (tasks.rohtremedia.com): project development overview

Status: **plan only**, 2026-11-28. This goes with `RESEARCH_REPORT.md`, which recommends **option D2: build a narrow video task board, MVP first, piloted next to Trello**.
"RohTre Tasks" is a working name. The product must not use the Trello name, logo, icons or code.

---

## 1. Purpose

**One place where a YouTube video moves from idea to published, with every piece in its own typed slot.**
- People and automations always find the right title, thumbnail, audio and link.
- Media cleans itself up 15 days after the work is done.

**Not the goal**
- A general project manager or a Trello replacement for everything.
- Cost savings (see the break-even section of the report).

## 2. Users and roles

| Role | Who | Can do |
|---|---|---|
| Owner | you | everything; billing and storage settings; API keys |
| Manager | social media manager | create boards and lists; add members; move any card; approve; extend expiry |
| Editor | video editors | create and edit cards on boards they belong to; upload into slots; move cards (not into "Published") |
| Client (later phase) | a client's contact | see only their own board; view cards; approve or request changes on title and thumbnail |
| Automation | an API key | scoped to chosen boards and actions (read cards, write audio, mark published) |

**Permissions are per board** and enforced in the database with Supabase row-level security, not only in the UI.

## 3. How it works (Kanban basics)

- **Workspace.** RohTre Media.
- **Board.** One per client or channel (for example TFV Gaming).
- **Lists.** The stages, for example: Ideas, Scripting, Voice-over, Editing, Review, Ready to publish, Published (Done).
  - Managers create and order lists.
  - One list per board is flagged **"Done list"**; that flag starts the expiry timer.
- **Cards.** One video each.
  - Drag and drop between lists and within a list.
  - The card front shows the chosen title, thumbnail A, a slot-completeness indicator (for example 5/7 filled) and the expiry countdown when it is in Done.
- **Live updates.** When someone moves a card, others see it move without reloading.

## 4. The YouTube card: sections and validation

| Section | Type | Validation (inline, before saving) | Source of the limit |
|---|---|---|---|
| Title A / B / C | text | A required to leave "Ideas"; 1–100 characters; no `<` or `>`; "chosen" radio | YouTube: 100 characters, no < > (developers.google.com/youtube/v3/docs/videos) |
| Thumbnail A / B / C | image slot | JPG or PNG only; at least 640 px wide; 16:9 checked with a warning; size cap **proposed 10 MB** (YouTube allows 50 MB, but we keep it small); "chosen" radio | support.google.com/youtube/answer/72431 |
| Description | long text | up to 5,000 characters (counted in **bytes** too, because the API limit is 5,000 bytes) | YouTube help and API |
| Script | long text | no limit; "Open full script" view; word count and estimated read time | — |
| Audio (voice-over) | audio slot | MP3, WAV or M4A; **size cap proposed 30 MB** (15–20 MB is typical); duration shown; replace keeps 1 previous version | brief |
| Final render | link | must be `https://`; accepted forms (seen 2026-11-30 on a real share link): `https://f.io/<code>` and `https://next.frame.io/share/<uuid>[/view/<uuid>]`; other forms are refused until a real example shows them; reject short, partial or unknown links with "Paste the full Frame.io share link, otherwise it can't be posted"; optional reachability check | brief, Frame.io help |
| Copyright check | image slot | JPG or PNG; required before the card can enter "Ready to publish"; **never** offered to automation as a thumbnail | brief |
| Status fields | system | published URL (YouTube link format), published at, done at, media expires at | — |

**Gates (hard rules)**
- A card cannot enter "Ready to publish" unless the chosen title, chosen thumbnail, description, Frame.io link and copyright screenshot are all present and valid.
- Every slot only accepts its own file type. A screenshot cannot be dropped into a thumbnail slot by accident: every slot has its own drop zone and label.

## 5. Storage and 15-day expiry

**Where things live**
- **Text and metadata** in Postgres (Supabase).
- **Media** in a private **Cloudflare R2** bucket. Keys look like `boards/{board}/cards/{card}/{slot}/{random}.{ext}`.
- **Videos** never: they stay on Frame.io.

**Upload path**
1. The browser asks our API for a presigned PUT URL. The server checks role, slot, type and size, and signs with a fixed Content-Type.
2. The browser uploads straight to R2. This avoids Vercel's 4.5 MB function body limit.
3. The browser confirms, and the server records the file (size, type, checksum).
- This is the same pattern as the Vault's signed Cloudinary uploads.

**Viewing.** Short-lived signed GET links. The bucket is never public, because the files are client-confidential.

**Expiry rules** (updated 2026-12-01 by owner decision; built in migration `20261201170000_expiry_15_days.sql`)
1. A card's clock (`done_at`) starts when it is **ticked complete, enters a Done list or is archived**, whichever comes first (`expiry_reason` says which). Unticking, leaving Done and restoring stop it when nothing else applies.
2. `expires_at = done_at + 15 days`. The database deletes expired cards itself every hour (pg_cron job `rohtrello-15-day-rule`), so it runs even when nobody has the app open. Stored files' keys go to the `storage_deletions` queue for R2.
3. **Day 12:** a warning badge, plus a line in the manager's daily digest.
4. **Keep:** a manager can extend by 15 days, at most twice; the extension is logged.
5. **Day 15: the whole card is deleted** (decided 2026-11-28): all R2 files, then all text and links (titles, description, script, Frame.io link, published URL) and the card's activity rows. R2 files are deleted first, and the database row only after that succeeds, so no orphan files remain.
6. **Safety net:** an R2 lifecycle rule deletes anything under `boards/` older than **45 days** (covers orphans and job failures).
   - This must be longer than the longest normal card life. Check it against real production times before enabling.
7. **Copyright screenshot:** same 15-day rule (decided).
8. **Export:** "Download card (ZIP)" (files plus a text file of every field) on any card before expiry.
9. **Archived lists** are deleted 15 days after archiving, with every card still in them. Boards and members are never auto-deleted.

## 6. API and automation design

- **REST, versioned:** `/api/v1/...`.
  - Authentication: `Authorization: Bearer <api key>`. Keys are created in settings, shown once, stored hashed, scoped to boards and permissions, and can be revoked. Each key has a last-used time.
- **Main endpoints**
  - `GET /boards`, `GET /boards/{id}/lists`, `GET /lists/{id}/cards`
  - `GET /cards/{id}`: typed JSON, e.g. `{ title: {a,b,c,chosen}, thumbnail: {a,b,c,chosen: {url, expires}}, description, script, audio, final_render_url, copyright_check, status }`
  - `POST /cards`, `PATCH /cards/{id}`, `POST /cards/{id}/move`
  - `POST /cards/{id}/slots/{slot}/upload-url` and then `.../confirm` (used by the text-to-speech bot to put audio straight into the audio slot)
  - `POST /cards/{id}/published` with `{ youtube_url }` (starts Done and expiry)
- **Webhooks** (outgoing): `card.created`, `card.moved`, `card.ready_to_publish`, `card.published`, `card.expiring`, `card.expired`.
  - Signed with HMAC-SHA256 in a header.
  - Retried with backoff (for example 1 min, 5 min, 30 min).
  - Delivery log visible to the owner.
- **upload-post flow** (example):
  1. The card enters "Ready to publish", which fires a webhook to our worker.
  2. The worker reads `/cards/{id}`.
  3. It calls upload-post `POST /api/upload` with:
     - `video`: a public URL of the final render (**needs a Frame.io direct-download link; check that Frame.io share links give one: open question**)
     - `title`: the chosen title
     - `description`
     - `thumbnail_url`: a signed link to the chosen thumbnail only
  4. On success it calls `/cards/{id}/published`.
- **Rate limiting** per key. Idempotency key on POSTs.
- **IDs for automation (added 2026-11-30, owner request).** Like Trello, every board, list, card, person and file has a permanent ID (a UUID that never changes when things are renamed or moved); cards also have a readable code such as TFV-042.
  - Admins (and managers, if agreed) can see and copy them: "Copy ID" in menus, a "Developer info" box on boards and cards, and `data-board-id` / `data-list-id` / `data-card-id` attributes in the page.
  - `/b/{CODE}.json` returns the whole board as JSON (board, lists, cards with every field, members, recent activity), like Trello's board `.json`, for a signed-in admin.
  - n8n and later custom code use these IDs with the API and webhooks above (for example "when a card enters list <id>").
- **Docs:** a simple OpenAPI file.

## 7. Data model sketch (Postgres)

```
profiles(id, name, email, avatar, created_at)
boards(id, name, client_name, done_list_id, card_retention_days=15, archived_at)
board_members(board_id, user_id, role: manager|editor|client)
lists(id, board_id, name, position, is_done_list, wip_limit?)
cards(id, board_id, list_id, position, created_by,
      title_a, title_b, title_c, title_chosen,
      description, script,
      final_render_url, published_url,
      thumbnail_chosen, done_at, expires_at, keep_count, trello_card_id, status)
attachments(id, card_id, slot: thumb_a|thumb_b|thumb_c|audio|copyright,
            storage_key, mime, bytes, width, height, duration_s,
            uploaded_by, uploaded_at, deleted_at, delete_reason: replaced|expired|manual)
activity(id, board_id, card_id, actor_id|api_key_id, action, data jsonb, at)
api_keys(id, name, hash, scopes jsonb, board_ids uuid[], created_by, last_used_at, revoked_at)
webhooks(id, url, secret_hash, events text[], board_ids uuid[], active)
webhook_deliveries(id, webhook_id, event, payload, status, attempts, next_try_at)
notifications(id, user_id, card_id, kind, read_at)
```

- Positions are fractional or ranked numbers so a drag and drop updates one row.
- Row-level security on every table is keyed by `board_members`.

## 8. Security

- Supabase Auth (email). Invite-only, no public sign-up.
- Row-level security per board, tested with an SQL test script (as in the Vault).
- Private R2 bucket. Signed GET links valid for minutes. Presigned PUT URLs that are slot-scoped and type-locked.
- API keys hashed, scoped and revocable. Webhooks signed.
- Secrets only in server environment variables, never `NEXT_PUBLIC_*`.
- Audit log for moves, uploads, deletions, extensions and key use.
- Backups:
  - Supabase daily backups exist on Pro (**UNVERIFIED for Free**).
  - Add a weekly JSON export of text data to R2 as our own backup.

## 9. Hosting (proposed)

| Part | Service | Expected cost |
|---|---|---|
| Web app and API | Next.js on Vercel, **same existing account** ("RohTre Media") | **Vercel Pro, $20 a month for 1 member**: the Hobby terms allow only personal or non-commercial use (https://vercel.com/legal/terms §4). Hobby limits: cron at most once a day, 5-minute functions. |
| Database, auth, realtime, cron | Supabase (**a new, separate project**; do not reuse the Vault's) | $0 on Free (2 active projects per org, pauses after 1 week inactive) or $25 a month on Pro |
| Media | Cloudflare R2 + lifecycle rule | $0 under 10 GB-month |
| Expiry job | Supabase scheduled function (pg_cron) or Vercel Cron, **UNVERIFIED which is free** | $0 expected |
| Email digest | a transactional email service (to choose; UNVERIFIED pricing) | $0 expected at our volume |

## 10. Trello versus RohTre Tasks

| | Trello (Standard) | RohTre Tasks |
|---|---|---|
| Boards, lists, cards, drag and drop | Yes, polished | Yes, basic |
| Typed YouTube sections | No (5 Custom Field types, no file field) | Yes |
| Inline link and file validation | No | Yes |
| Automation reads the right file | Guesswork from the attachments list | Guaranteed by slot |
| Auto-delete media after 15 days | No | Yes |
| API and webhooks | Yes (rate limited) | Yes (our own, shaped for our flow) |
| Mobile apps, Power-Ups, rich notifications | Yes | No (web only, digest emails) |
| Comments, custom fields | Yes | Yes from Phase 4.7 (deleted with their card at expiry) |
| Cost | **$48 a month today** (8 users × $6, billed monthly), +$6 per new member | $0–45 a month hosting (flat) + your time |
| Maintenance | none | ours |

## 11. Success criteria (pilot gate before moving clients)

1. Four weeks on one internal board with **0 wrong-field automation posts**.
2. **0 unintended media losses**: every expiry was warned and logged.
3. Editors finish a card in the same time or less than in Trello (ask them; time 5 cards).
4. upload-post or the text-to-speech bot runs end to end through the API with no manual copying.
5. Uptime problems: no more than 1 blocking incident a month; each fixed within 1 working day.
6. Monthly hosting stays within the agreed budget (proposed at most $25).

## 12. Draft phased roadmap (11 phases)

Each phase ends with a short report, a manual test checklist, and a stop for your approval.

| # | Phase | Outcome |
|---|---|---|
| 1 | Foundation | New repo; Next.js + Supabase project (new); environment layout; no UI theme yet; database migration **written but not applied** until approved |
| 2 | Auth and roles | Invite-only login; boards and members; row-level security plus an SQL permission test |
| 3 | Boards, lists, cards | Create, rename and order lists; card CRUD; drag and drop with positions; Supabase Realtime updates |
| 4 | Typed card and validation | All sections from section 4; inline errors; "Ready to publish" gate |
| 5 | Media slots on R2 | **Done 2026-12-10, tested by the owner on localhost.** Presigned uploads straight to the private R2 bucket with progress, signed viewing and download, thumbnails A/B/C (one each, Choose = cover, 640 px minimum), many voice-over files (MP3, WAV, M4A, OGG, Opus, AAC, FLAC) with Rohtrello's own player, many copyright screenshots (any image format), any non-video file in Attachments (videos refused: they stay on Frame.io), replace and remove delete the R2 copy at once, deleted cards, lists and boards remove their files, daily `/api/cron/storage` cleanup. ZIP export moved to Phase 6 (rest); the 45-day lifecycle rule waits until production times are known |
| 6 | Expiry | done_at and expires_at; day-12 warning; keep and extend; scheduled deletion job; lifecycle rule (set by you in Cloudflare); activity log. **Rest built 2026-12-14:** Download card (ZIP) from the card menu and the expiry banner (card.txt with every field, script and versions, all stored files, streamed from R2); daily email digest at 08:00 India time via Resend (overdue, due in 24 hours, checklist items, unread notifications; managers: cards deleted within 3 days and cards finished yesterday), per-person switch in Settings > Notifications, test send for admins. **Done 2026-12-14, tested by the owner:** Resend connected (mail.rohtremedia.com verified), digest with the RohTre Media logo received in Gmail, ZIP download works. The lifecycle rule still waits for production times |
| 4.5 | Trello-style board shell (owner request, 2026-11-30) | Dock, Switch boards, Create board panel, board menu (about, labels, activity, archived, export, copy, template, close), card quick-edit (labels, members, cover, due date, move, copy), private Inbox, month Planner |
| 4.6 | Trello-style cards and lists (owner request, 2026-11-30) | Videos and Shorts as Frame.io links, Audio section (uploads in 5), Script versions as text (current + 3 old), checklists with dates, assignees and convert-to-card, list colours, pin, sort, copy, move; card header, ⋯ menu, complete tick; archive with Undo |
| 4.7 | Labels, custom fields, comments and activity (owner request, 2026-12-01) | 4.7A: board labels with 30 colours plus no colour, edit and create panel, delete with a card count and Undo, card-front labels that fold into slim bars, colourblind friendly mode per person, default label set for new boards, due date status on the card (Complete, Overdue, Due soon). 4.7B: custom fields per board (Text, Dropdown with coloured options, Member, Date, Checkbox, Number), manager with drag to reorder and suggested fields, default set for new boards, badges on the card front. 4.7C: comments (plain text with links; managers and editors write, clients read) and a card activity log written by the database for every change, Show details, board Activity from the same log. Phase 4 ends here; Phase 5 is next |
| 7 | Public API, webhooks and IDs | API keys, `/api/v1`, OpenAPI file, signed webhooks with retries and a delivery log, visible "Copy ID" and developer info, `/b/{CODE}.json` board export. **Built 2026-12-15** (migration 20261215100000): Admin > Developers (keys read/write and per board, webhooks with events and boards, test event, delivery log with Try again, IDs with Copy and Board JSON); keys hashed and act as the admin who made them (activity, Ready gate and Done rules apply), 120 requests/minute, Idempotency-Key; webhooks sent by the database (pg_net, pg_cron every minute), HMAC-SHA256 signed, retried after 1/5/30 min, card.created/moved/ready_to_publish/completed/published/expiring/expired/deleted; Copy card ID (card menu) and Board ID (board menu > Export) for managers and admins; data-board/list/card-id attributes. **7B, same day** (migration 20261215140000): comments, checklists and items, labels (and creating board labels), card members, custom field values, links and reference videos, script versions, archive and restore, card search, activity logs, board members and fields (public.api_do, public.api_board); public documentation page `/developers` built from the OpenAPI file, with n8n, Python, AI-agent and upload-post guides; checked in a rolled-back test (every action worked and was logged under the admin, wrong-board label and archived card refused). **7C, 2026-12-16** (migration 20261216100000): lists (create, rename, recolour, archive, restore), label edit and delete, comment edit, card copy, search, /me, webhooks API; docs page rebuilt like Trello's REST reference (resource menu with operations, Operations box, fields left, curl/Node.js/Python samples right); checked in a rolled-back test. Guide: docs/api.md. Live webhook signature checked against httpbin.org; write path and gate checked in a rolled-back test; RLS test 98/98. Owner test 2026-12-16: webhook ping delivered to webhook.site with signature headers, delivery log Delivered. API key request still to try |
| 8 | Automations | upload-post worker on "Ready to publish"; text-to-speech writes the audio slot; dry-run mode first |
| 9 | UI pass | "Studio Desk" design (section 14): paper and ink palette, RohTre red used sparingly, grotesk + mono type, slate cards, edit-bay card view, keyboard shortcuts; responsive layout; notification digest |
| 10 | Trello importer | Read-only import of active boards, lists and cards, one board at a time, dry run first; attachments land in a "To sort" tray for an editor to confirm; no duplicates on re-run |
| 11 | Pilot and gradual move | One internal board live next to Trello; success-criteria review; then one client at a time; Trello seats reduced as each board moves; Trello cancelled only after all boards move |

## 13. Open questions

1. ~~Trello bill~~: **answered.** Standard, 8 users, $48 a month, billed monthly. Still to do: list who the 8 members are, so anyone on one board only can become a free single-board guest now.
2. Real counts: editors, managers, clients, boards and cards a month; real thumbnail and audio sizes (measure one month).
3. ~~Timer and scope~~: **answered.** Done list starts it; the whole card is deleted at day 15.
4. ~~Copyright screenshot retention~~: **answered.** 15 days, same as the card.
5. Real Frame.io share links (5 samples), and can upload-post fetch the video from them directly?
6. Do clients log in in version 1, or later?
7. How many Supabase projects are active now (Free allows 2)? Is a Vercel Pro team already paid?
8. Who owns maintenance, and how many hours a month are guaranteed?
9. Is "Ashutosh" (from the call) a person, a workspace or a client group?
10. Product name and subdomain DNS: who controls `rohtremedia.com` DNS?

## 14. UI design direction: "Studio Desk"

The UI is built in **phase 9**. Phases 1–8 use plain, functional screens. This replaces the earlier "copy the website theme" note: the platform gets **its own look**, a quiet production-studio tool. It borrows only the RohTre red and logo from the website. It does not copy any existing website or app.

### 14.1 The idea
It should feel like a **studio desk**: an editing bay, slate boards, tape labels on a rack. Calm, dense and precise, built for people who sit in it all day. **It should look made by hand by a designer with opinions, not generated.**

### 14.2 Colour (few colours, used with purpose)
| Token | Value | Use |
|---|---|---|
| `paper` | `#F3F1EC` | app background (warm, not pure white) |
| `sheet` | `#FBFAF7` | cards, panels |
| `ink` | `#16150F` | main text, 1 px rules |
| `ink-2` | `#6B685F` | labels, metadata |
| `rule` | `#16150F` at 12% | dividers, card borders |
| `rec` | `#D4000F` (RohTre red) | **only** for: the "live / in progress" dot, required-field errors, the primary button |
| `ok` | `#2F6B3A` | valid slot ticks |
| `amber` | `#B86E00` | expiry warning (day 12+) |
| Dark mode | `#121210` background, `#1B1B18` sheet, same accents | the editor's night mode, toggled by the user |

There are no gradients, no glow and no glass blur. Red stays rare so that it means something.

### 14.3 Type
- **Interface (decided 2026-11-28):** **Inter**, the open font that Trello's app font (Atlassian Sans) is based on. Base size 14 px, like Trello.
- **Metadata (decided):** **JetBrains Mono** (the base of Atlassian Mono), for card codes, timecodes, file sizes, character counters and dates.
- **Board titles:** a tight, slightly condensed heavy weight, all caps, with letter spacing. This is the tape-label feel.
- Both fonts are under the SIL Open Font License 1.1 (verified from their official licence files, 2026-11-28). Atlassian's own fonts are not used.
- **The UI pass was moved earlier**: the app frame (top bar, sidebar, board tiles), sign-in and settings pages were redesigned after phase 2; phase 9 polishes the board and card screens.

### 14.4 Layout and details that make it feel hand-made
- **Top bar:** the RohTre mark, a board switcher shown as a row of "tape labels", search, and the user. One line, 48 px.
- **Board:** lists are columns separated by **1 px vertical rules**, not floating rounded boxes. Each list header shows its name in caps plus a mono count, for example `EDITING · 04`.
- **Card front ("slate"):**
  - top-left: the card code in mono, e.g. `TFV-042`
  - middle: the chosen title
  - a thumbnail-A strip in 16:9
  - bottom: 7 small **slot pips** (●○), one per section, filled when valid
  - top-right: the expiry shown like a timecode, e.g. `D-03` in amber
  - corners: square or 4 px radius, not big round bubbles
- **Card detail:** a **two-column "edit bay"**.
  - Left, a vertical **slot rail**: Titles, Thumbnails, Description, Script, Audio, Render, Copyright. Each has a pip and a mono state (`OK`, `MISSING`, `BAD LINK`).
  - Right, the selected slot's editor.
  - Thumbnails A/B/C sit side by side like a **contact sheet**, with a "chosen" mark like a grease-pencil circle.
  - Audio shows a thin waveform with duration in mono.
  - The script opens in a readable reading column (about 70 characters wide).
- **In progress:** a small pulsing red **REC dot** beside the user's name on a card.
- **Errors** sit directly under the field in red mono, written in plain words: `Link too short: paste the full Frame.io share link.`
- **Empty states** are short and dry, e.g. `No cards. Drag one here or press N.`, with no illustrations or mascots.
- **Keyboard first:** `N` new card, `E` edit, `→`/`←` move card, `/` search.
- **Motion:** 120–160 ms, ease-out, only for drag, open and close. No bouncing.
- **Icons:** one thin-line icon set used sparingly. Text labels are preferred.

### 14.4b Trello-familiar, not Trello-copied
- People should work exactly as they do in Trello: "+ Add a card" at the bottom of a list, click to open a card, drag cards and lists, edit titles inline, archive instead of delete, switch boards from the top bar.
- The **habits** are the same; the **look** (colours, icons, logo, layout chrome) is ours.

### 14.4c Custom icons
- **App icon and favicon:** a RohTre "slate" mark (a clapperboard-style tab with an R), in ink and RohTre red, plus a one-colour version. Sizes 16, 32, 180, 192 and 512 px.
- **Interface icons:** about 16 hand-drawn SVG icons on one 20 px grid with a 1.5 px stroke: board, list, card, title, thumbnail, description, script, audio, Frame.io link, copyright check, done, expiry clock, keep, ZIP, API key, webhook.
- No icons from Trello or any other product.

### 14.5 Avoid (the "AI-generated" look)
- purple or blue gradients, glassmorphism, neon glows
- emoji as icons
- everything rounded at 16 px or more
- big hero sections inside a work tool
- stock 3D illustrations
- centred marketing copy
- "✨ AI" badges
- identical card grids with drop shadows everywhere
- copying Trello's blue, its layout chrome, or any other product's design

### 14.5b Finalised UI (2026-11-30, replaces the colour and type tables above where they differ)
- **Font:** Parkinsans for the whole interface (owner's choice; SIL OFL 1.1, verified at github.com/google/fonts/blob/main/ofl/parkinsans/OFL.txt). JetBrains Mono stays for card codes, counters and dates.
- **Colours:** ink `#1B1722` (top bar, text), warm paper `#FAF7F2` / `#F3F0EA`, RohTre red `#E11D2A` for primary buttons, tape yellow `#FFC23D` as the single accent (highlights, focus ring, invite code), green `#1F8A5B` for valid sections, amber `#B86E00` for expiry. Board backgrounds: eight deep tones (crimson, forest, plum, rust, navy, teal, graphite, berry).
- **Structure (task-board habits, our look):** landing page `/`, sign in `/login`, sign up with an invite code `/signup`, boards home `/boards`, board with lists and cards, card back as a modal with one section per slot, a section strip (7 chips) and a side column of actions.
- **Preview:** `/design` shows the board and an opened card with made-up sample data. Phase 3 feeds real data into the same components (`src/components/board/`).
- **Sign-up:** invite only. The owner creates a one-time code (12 characters, 7 days, 5 wrong tries) on People & access; only its SHA-256 hash is stored. The database allowlist trigger still refuses any email that was not invited.

### 14.5c Name, logo, font (2026-11-30, replaces 14.5b where they differ)
- **Name:** **Rohtrello by RohTre Media** (owner's choice). Note: the name contains "trello", a trademark of Atlassian. Fine for an internal, invite-only tool; get legal advice before selling it or marketing it publicly. UNVERIFIED: no trademark search was done.
- **Logo:** an "R" made of the product itself: a board column (stem), a play button (bowl) and a yellow card sliding out (leg), on a RohTre-red tile. Own drawing; it does not reuse Trello or Atlassian artwork. Files: `src/app/icon.svg`, `LogoMark` in `src/components/brand.tsx`.
- **Font:** Onest for everything (owner's choice, 2026-11-30, picked for readability; SIL OFL 1.1, verified at github.com/google/fonts/blob/main/ofl/onest/OFL.txt). Earlier picks (Inter, Parkinsans, Azeret Mono, Work Sans) and JetBrains Mono are no longer used.
- **Landing motion:** text lines slide up on load; the hero board drags card TFV-042 from Scripting to Review to Published on a 10 s loop with live toasts; floating thumbnails; a scrolling ticker; a moving dot along the 7 stages; the 7 card sections tick one by one; sections fade in on scroll. Everything stops when the visitor's system asks for reduced motion.

### 14.6 Rough wireframe
```
┌ RohTre ▌ [TFV GAMING] [CLIENT B] [CLIENT C]          /search      ● You ┐
├──────────────┬──────────────┬──────────────┬──────────────┬──────────────┤
│ SCRIPTING·03 │ VOICE-OVER·02│ EDITING·04   │ REVIEW·01    │ PUBLISHED·06 │
│┌────────────┐│┌────────────┐│┌────────────┐│              │┌────────────┐│
││TFV-042  ●  │││TFV-039     │││TFV-037     ││              ││TFV-031 D-03││
││Best 5 comps│││[thumb 16:9]│││[thumb 16:9]││              ││[thumb 16:9]││
││●●○○○○○     │││●●●●○○○     │││●●●●●●○     ││              ││●●●●●●●     ││
│└────────────┘│└────────────┘│└────────────┘│              │└────────────┘│
└──────────────┴──────────────┴──────────────┴──────────────┴──────────────┘
```
