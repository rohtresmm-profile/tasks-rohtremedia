# Setup (phase 1)

Everything here is done by you. Claude never creates accounts or applies
database changes without your written "apply".

## Already done
- Supabase project **Tasks-Rohtre-Media** (ref `zkxjqtnhgpttdloidgwf`, region ap-northeast-1) is created.
- This folder is linked to it (`npx supabase link`). The link state lives in
  `supabase/.temp/`, which is kept out of git.
- Git: branch `dev`, remote `origin` = github.com/rohtresmm-profile/tasks-rohtremedia,
  locked to the **rohtresmm-profile** GitHub account for this folder only.

## 1. Fill in .env.local
1. Copy `.env.example` to `.env.local` (same folder).
2. Supabase Dashboard → project **Tasks-Rohtre-Media**:
   - **Project URL**: the "Connect" button (or Settings → Data API). Paste it as
     `NEXT_PUBLIC_SUPABASE_URL`.
   - **Publishable key** (starts with `sb_publishable_`): Settings → API Keys.
     Paste it as `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Never paste the **secret** key into `.env.local`, chat, or any `NEXT_PUBLIC_*` name.

## 2. Run the app on your computer
```powershell
cd C:\Agents\tasks-rohtremedia
npm install        # only if node_modules is missing
npm run dev
```
Open http://localhost:3000. The status page should say **"Reachable, and the key is accepted."**

## 3. Review the database migration (do NOT apply yet)
- File: `supabase/migrations/20261128120000_core_schema.sql`.
- It creates 7 tables (profiles, boards, board_members, lists, cards,
  attachments, activity) with row-level security ON and no access rules
  yet, so nothing is readable through the API until phase 2.
- Optional dry run (shows what would change, changes nothing):
  ```powershell
  npm run db:push:dry
  ```
  It may ask for the database password: type it in your terminal only.
- When you are happy, tell Claude **"apply"**. Only then is the real push run:
  `npx supabase db push --remote`.

## 4. After the migration is applied (later)
- Regenerate database types: `npm run db:types`.

---

# Phase 2: login and roles (done 2026-11-28)

- **Secret key:** `SUPABASE_SECRET_KEY` is in `.env.local` (server only, git-ignored).
- **Access rules + invite-only:** migrations `20261128130000_access_rules.sql` and
  `20261128140000_invite_only.sql` are applied. A new login is refused by the
  database unless its email was added by the owner page first, so public
  sign-up is closed even if the Auth setting stays on.
- **Owner login:** created; the first password is in `OWNER_LOGIN.local.txt`
  (git-ignored). Change it on the Account page, then delete that file.
- **Access test:** `npx supabase db query --remote -f supabase/tests/rls_test.sql` (Supabase CLI 3 asks you to confirm; the script reports its results as an error on purpose so all test data is rolled back)
  -> expected `RLS TEST RESULTS: 60 passed, 0 failed` (was 30 at phase 2) (shown as an error on purpose;
  it rolls the test data back).

# Admin panel (done 2026-11-30)

- Migration `20261130130000_admin_panel.sql` (applied): `profiles.suspended_at`
  (a suspended person loses all access in the database) and the `admin_audit` log.
- Admin panel at `/admin`: overview, people, invites, boards, audit log.
- Owner login is now `rohtrello@admin.com` (change the password before going live).

# Phase 3: boards, lists, cards (done 2026-11-30)

- Migrations `20261130140000_boards_phase3.sql` and `20261130141000_fix_create_card.sql`
  (applied): `create_card` (safe card numbers), `move_card` (only managers and
  admins move cards into or out of the Done list; moves are logged),
  `rebalance_list(s)`, and Realtime for `lists` and `cards`.
- Library: `@hello-pangea/dnd` 18.0.1 (Apache-2.0) for drag and drop.
- Boards open at `/b/CODE` (for example `/b/TFV`); a card opens with `?card=42`.
- Search at `/search` (titles A/B/C or a code like TFV-042); press `/` anywhere.
- Access test expected `RLS TEST RESULTS: 44 passed` at the end of phase 3.

# Phase 4: the video card (done 2026-11-30)

- Migrations `20261130150000_video_card.sql` and `20261130151000_fix_card_missing.sql`
  (applied): Frame.io and YouTube link rules, "chosen title must be filled",
  `card_missing()` and the Ready gate trigger.
- Frame.io link forms accepted (seen 2026-11-30 on the owner's real link
  https://f.io/rAblpNlu): `https://f.io/<code>` and
  `https://next.frame.io/share/<uuid>[/view/<uuid>]`. Saving also asks Frame.io
  whether the share exists.
- Until phase 5 adds uploads, no card can enter the Ready list (it needs a
  chosen thumbnail and the copyright screenshot).
- Access test now expects `RLS TEST RESULTS: 53 passed, 0 failed`.

# Board polish (2026-11-30)

- Migration `20261130160000_board_background.sql` (applied): `boards.background`
  stores a short token (colour, gradient or preset), checked by the database.
- Backgrounds: 12 colours, 12 gradients, 8 CSS-drawn patterns (no image files),
  plus a custom colour or gradient. Own photos come with uploads (phase 5).
  Pinterest images are not used: they belong to their creators.
- ☰ button hides or shows the sidebar (remembered); on phones it slides in.

# Sharing, dropdowns, app switcher (2026-11-30)

- Migration `20261130170000_board_sharing.sql` (applied): `board_links` (one invite
  link per board, editor or client only), `board_invites` (server only), and the
  functions `board_link_info` and `join_board_by_link`. RLS tests: 60 passed.
- Board "Share" dialog: add people by name, invite a new email (admin), create /
  copy / delete the invite link, change roles, remove people.
- Invite links look like `/invite/b/<32-char token>/<board-name>`; a signed-in
  person confirms on a "Join board" page. Links never create logins.
- Themed dropdown `src/components/ui/core/select.tsx` replaces every native select.
- App switcher (four squares): rohtremedia.com, vault.rohtremedia.com,
  seller.rohtremedia.com, with their own icons in `public/apps/`.

# Phase 5: file uploads on Cloudflare R2 (built 2026-12-09)

Migration `20261209100000_file_uploads.sql` (applied): the `file` slot for any
attachment (never video), type and size rules per slot, storage keys tied to
their card, and removed or replaced files queued for deletion.

## 6. Connect R2 (you do this; Claude never creates accounts or keys)
1. Cloudflare dashboard -> **R2** -> **Create bucket**, e.g. `rohtrello-files`.
   Keep it **private** (no public access, no r2.dev URL).
2. R2 -> **Manage API tokens** -> **Create API token**: permission
   **Object Read & Write**, limited to that one bucket.
3. Put these in `.env.local` (and later in the host's server settings):
   `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, and
   `CRON_SECRET` (any long random string). Never in chat or git.
4. Bucket -> **Settings** -> **CORS policy**, paste (add the live address when known):
   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:3000"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["content-type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   Without it the browser cannot upload ("The upload was blocked").
5. Bucket -> **Settings** -> **Object lifecycle rules** -> add: prefix `boards/`,
   delete objects **45 days** after upload (safety net for leftovers; see
   docs/history/PROJECT_DEVELOPMENT.md section 5. Check it against real production times first).
6. Restart `npm run dev`. Open a card: Thumbnails, Voice-over, Copyright check
   and Attachments now accept files.

Follow-up `20261210100000_multi_voice_copyright.sql` (applied 2026-12-10): voice-over
and copyright check hold many files (only thumbnails A, B, C hold one each);
voice-over also takes OGG, Opus, AAC and FLAC; copyright screenshots take any
common image (JPG, PNG, WebP, GIF, HEIC/HEIF, AVIF, BMP, TIFF) up to 20 MB.
The 45-day lifecycle rule (point 5) is not set yet: add it only once the longest
production time is known, as it counts from the upload, not from completion.

## How files are removed
- Remove or replace a file: its R2 copy is deleted at once.
- A card deleted by the 15-day rule, a deleted list or board: the keys go into
  `storage_deletions`, and `/api/cron/storage` deletes them (daily at 03:17 UTC
  from `vercel.json`; hourly is possible on Vercel Pro). By hand:
  `curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/storage`

# Phase 8: AI rewrite (built 2026-12-10)

Migration `20261210120000_ai_rewrite.sql` (applied): `ai_suggestions` keeps each
run (titles per thumbnail, description, hashtags, model, token counts, who, when).

## 7. Connect OpenAI (you do this; Claude never creates accounts or keys)
1. platform.openai.com -> Settings -> Billing: add credit (start with $5 to $10).
2. API keys -> Create new secret key, name `rohtrello-server`.
3. Add `OPENAI_API_KEY=...` to `.env.local` (and later to the host's server settings).
   Optional: `OPENAI_MODEL` (default `gpt-5.4-mini`).
4. Restart `npm run dev`. On a card with thumbnails and a script, press
   **Generate** in the A/B test section (thumbnail + title pairs A, B, C).

How it works: the server reads the thumbnails from R2 and the card's current
script, sends them to OpenAI (images at low detail to keep the cost small),
and saves the answer on the card. Nothing on the card changes until someone
presses Use. Limits: one run per card every 15 seconds, 60 runs per person a day.

# Phase 6 (rest): ZIP download and daily digest (built 2026-12-14)

## Download card (ZIP)
Card menu (the three dots) -> **Download card (ZIP)**, or **Download ZIP** on the
"Deleted in N days" banner. Anyone who can open the card can download it. The ZIP
holds `card.txt` (every field, checklist and comment), `script.txt` (current
script), every script version, and the stored files in folders: `thumbnails`,
`voice-over`, `copyright`, `files`. Files stream from R2 straight into the
download (`/api/cards/<id>/zip`), so big cards work too (limit 3.5 GB per ZIP).
Videos are not in it: they live on Frame.io (their links are in card.txt).

## Daily email digest
Migration `20261214100000_daily_digest.sql` (applied): `profiles.digest_email`
(each person's switch in Settings > Notifications, on by default) and
`profiles.digest_sent_on` (at most one digest per India-time day).

Every morning at 08:00 India time (`30 2 * * *` UTC in `vercel.json`)
`/api/cron/digest` emails each person, only when something needs them:
overdue cards, cards and checklist items due within 24 hours, unread
notifications from the last 24 hours; managers and admins also get cards the
15-day rule deletes within 3 days and cards finished in the last 24 hours.

## 8. Connect email (you do this; Claude never creates accounts or keys)
The digest is sent with Resend (resend.com). Check its current free plan
limits on resend.com/pricing (not verified here).
1. Sign up at resend.com.
2. Domains -> Add domain: `rohtremedia.com` or a subdomain such as
   `mail.rohtremedia.com`. Resend shows DNS records; add them where the
   domain's DNS is managed (Cloudflare: DNS -> Records, "DNS only"), then
   press Verify in Resend.
3. API Keys -> Create API key, name `rohtrello-digest`, permission
   "Sending access".
4. In `.env.local` (section 5) fill in:
   - `RESEND_API_KEY=` the key
   - `DIGEST_FROM=Rohtrello <digest@mail.rohtremedia.com>` (any address on the verified domain)
   - `APP_URL=http://localhost:3000` (later `https://rohtrello.rohtremedia.com`)
5. Restart `npm run dev`. Settings -> Notifications -> **Send me a test digest now**.
6. The real run by hand (sends to everyone with something to report, once a day;
   add `?force=1` to send again today):
   `curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/digest`

## 8. Power-Ups (built 2026-12-23)

Migration `20261223100000_power_ups.sql` (applied). Each board switches them on
in Board menu → Power-Ups (board admins).

| Power-Up | What you need |
|---|---|
| Discord alerts | In Discord: channel settings → Integrations → Webhooks → New Webhook → Copy Webhook URL. Paste it in the Power-Up. |
| YouTube stats | A free YouTube Data API key: console.cloud.google.com → new project → APIs and services → enable "YouTube Data API v3" → Credentials → Create API key → restrict it to YouTube Data API v3. Add `YOUTUBE_API_KEY=...` to `.env.local` and to Vercel's server settings. The free quota (10,000 units a day) covers about 500,000 video look-ups a day. |
| Calendar feed | Nothing. Copy the link from the Power-Up; in Google Calendar: Other calendars → + → From URL. |
| Card repeater | Nothing. Open a card → Add to card → Repeat. Copies are made every 15 minutes by pg_cron (`rohtrello-card-repeater`). |
| Card aging | Nothing. |

Stats are refreshed at most every 3 hours, when someone opens the board.

## 9. Voice-over with ElevenLabs (Phase 8b, built 2026-12-24)

Migration `20261224100000_powerup_voice.sql` (applied). The Voice-over Power-Up
turns a card's script into an MP3 in its Voice-over section.

1. Make an ElevenLabs account (elevenlabs.io). Pick a plan with enough
   characters a month: a 10-minute voice-over is about 9,000 characters.
2. Developers → API keys → Create API key, name `rohtrello-server`. Allow at
   least Text to Speech and Voices (read); User (read) shows credits left.
3. Add `ELEVENLABS_API_KEY=...` to `.env.local` (and to Vercel at go-live), restart `npm run dev`.
4. On a board: plug button → Voice-over (ElevenLabs) → switch on, pick the default voice and model, Save.
5. On a card with a script: Voice-over → Generate voice-over → Generate.

Who can: people with AI access (Admin → People → Feature access) who can edit the card.
Long scripts are split at paragraphs and joined into one MP3 (up to 60,000 characters).

## 10. Admin → Integrations: change API keys after go-live (built 2026-12-24)

Migration `20261224120000_integrations.sql` (applied). Admins paste, test,
replace or remove the keys of OpenAI (and its model), ElevenLabs, YouTube Data
API and Resend (and the sender) in **Admin → Integrations**. A saved key is used
within a minute, with no redeploy.

- Keys are stored encrypted in Supabase Vault. Nobody can read a key back (not
  even admins); the page shows only its last 4 characters.
- Order: the key saved in the admin panel, else the server setting
  (`OPENAI_API_KEY`, `OPENAI_MODEL`, `ELEVENLABS_API_KEY`, `YOUTUBE_API_KEY`,
  `RESEND_API_KEY`, `DIGEST_FROM`). The server settings can stay as a backup.
- Every save or removal is in Admin → Audit log.
- Stay in the server settings (Rohtrello needs them to start): Supabase keys,
  Cloudflare R2 keys, `CRON_SECRET`, `APP_URL`.


## 11. Google sign-in (built 2026-12-26; you do this once, Claude never creates accounts or keys)

The "Continue with Google" button is on /login and /signup. It stays grey until
Google is switched on in Supabase, then starts working within a minute (no
redeploy). Still invite only: the database refuses any email nobody invited.
An invited person who uses Google needs no invite code, because Google proves
the email is theirs. Someone who already has a password can use both.

1. **Google** (https://console.cloud.google.com/auth/clients/create): sign in with
   the company account, pick or make a project, and fill in the app name and
   support email if it asks. Then create a client:
   - Application type: **Web application**
   - Authorized JavaScript origins: `http://localhost:3000` and `https://rohtrello.rohtremedia.com`
   - Authorized redirect URIs: `https://zkxjqtnhgpttdloidgwf.supabase.co/auth/v1/callback`
     (the same address is shown on the Supabase page in step 2; copy it from there)
   - Scopes: the basic ones only (openid, email, profile).
2. **Supabase** → Authentication → Sign In / Providers → **Google**: switch it on,
   paste the Client ID and the Client Secret, save. Never paste the secret in a chat.
3. **Supabase** → Authentication → **URL Configuration** → Redirect URLs, add both:
   - `http://localhost:3000/auth/callback`
   - `https://rohtrello.rohtremedia.com/auth/callback`

If the browser shows "HTTP ERROR 431" on localhost: too many cookies from other
local projects. `npm run dev` already allows more (scripts/dev.mjs); restart it, or
delete the cookies of localhost.

If Google shows "access blocked" for other people, the app is still in testing:
Google Auth Platform → Audience → add them as test users, or publish the app.

Code: `src/app/auth/google-actions.ts` (start), `src/app/auth/callback/route.ts`
(return), `src/lib/invite-accept.ts` (invite check), `src/lib/google-login.ts` (is it on?).
