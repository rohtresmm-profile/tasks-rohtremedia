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
  `npx supabase db push --linked`.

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
- **Access test:** `npx supabase db query --linked -f supabase/tests/rls_test.sql`
  -> expected `RLS TEST RESULTS: 30 passed, 0 failed` (shown as an error on purpose;
  it rolls the test data back).
