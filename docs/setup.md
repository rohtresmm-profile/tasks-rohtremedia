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

# Phase 2: login and roles

## 5. Add the secret key (server only)
1. Supabase Dashboard -> Settings -> **API Keys** -> **Secret keys** -> copy the key (starts with `sb_secret_`).
   If none exists, create one there.
2. Add a line to `.env.local` yourself:
   `SUPABASE_SECRET_KEY=sb_secret_...`
3. Never paste it in chat, never in a `NEXT_PUBLIC_*` name. It is only read on the server, by the owner page, to create logins.

## 6. Turn off public sign-up
Supabase Dashboard -> **Authentication** -> **Sign In / Providers** -> turn **off** "Allow new users to sign up". Keep the **Email** provider on (that is how people sign in).
Even if this were left on, a stranger who signs up sees nothing: they are on no board.

## 7. Apply the access rules
After you say **"apply"**, Claude runs `npx supabase db push --linked` for
`supabase/migrations/20261128130000_access_rules.sql`.

## 8. Make yourself the owner (one time)
1. Supabase Dashboard -> **Authentication** -> **Users** -> **Add user** -> **Create new user**:
   your email, a strong password, tick **Auto Confirm User**.
2. SQL Editor -> run (put your email in):
   ```sql
   update public.profiles set is_owner = true, name = 'Your Name' where email = 'you@example.com';
   ```
   This is the only way to become owner; the app cannot do it.

## 9. Run the access test
SQL Editor -> paste all of `supabase/tests/rls_test.sql` -> Run.
Expected: an **error** that reads `RLS TEST RESULTS: N passed, 0 failed (all test data rolled back)`.
The error is on purpose: it rolls back the test data.
