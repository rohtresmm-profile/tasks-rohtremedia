# Going live at https://rohtrello.rohtremedia.com

The code works on any address: links in emails, the API docs and
openapi.json use `APP_URL`, and on Vercel's production deployment they fall
back to `https://rohtrello.rohtremedia.com` (src/lib/app-url.ts). Nothing in
the code points at localhost except the local-development fallback.

## 1. Vercel project
- Import the GitHub repo, **production branch: `main`** (work happens on `dev`).
- Environment variables (Production), copied from `.env.local`, except:
  - `APP_URL=https://rohtrello.rohtremedia.com`
- Needed: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `SUPABASE_SECRET_KEY`, the R2 settings, `CRON_SECRET`, `OPENAI_API_KEY`
  (and optional `OPENAI_MODEL`), `RESEND_API_KEY`, `DIGEST_FROM`, `APP_URL`.
- Cron jobs come from `vercel.json` (storage clean-up, daily digest). Vercel
  sends `CRON_SECRET` with them automatically.
- Dubs finish in the background without a Vercel cron job: while a dub runs, the
  database calls `/api/cron/dubs` every minute (`private.run_dub_worker`). The
  live server registers its own address when the first dub is started, so there
  is nothing to set up. It needs `APP_URL` (above) to be the https address.

## 2. Domain
- Vercel → Project → Domains → add `rohtrello.rohtremedia.com`.
- At the DNS host of rohtremedia.com: the CNAME record Vercel shows.

## 3. Supabase (Authentication → URL Configuration)
- Site URL: `https://rohtrello.rohtremedia.com`
- Redirect URLs: `https://rohtrello.rohtremedia.com/**` (keep `http://localhost:3000/**` for development).
- Google sign-in: the Google client also needs the live address, see `docs/setup.md` section 11.

## 4. Cloudflare R2 (bucket → Settings → CORS policy)
- Add `https://rohtrello.rohtremedia.com` to `AllowedOrigins` next to
  `http://localhost:3000`, or uploads from the live site are blocked.

## 5. After the first deploy
- Open https://rohtrello.rohtremedia.com/developers: the Base URL must read
  `https://rohtrello.rohtremedia.com/api/v1`.
- n8n / webhooks: use the live address in n8n and point webhooks at a public
  https receiver (not localhost).
- Start one short dub, close Rohtrello completely, and wait for the 🔔.
- Send a test digest from Settings and check the links in the email.
