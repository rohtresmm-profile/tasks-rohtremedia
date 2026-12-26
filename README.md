# Rohtrello by RohTre Media

Video production boards for RohTre Media: boards per client or channel, lists as
stages, one card per video. Invite only. Live address (not deployed yet):
https://rohtrello.rohtremedia.com

Stack: Next.js 16 · React 19 · Supabase (database, login, live updates) ·
Cloudflare R2 (files) · Vercel. Services: OpenAI, ElevenLabs, YouTube Data API, Resend.

## Where things are

| Folder or file | What |
|---|---|
| `src/app/(app)/` | Every signed-in page: home, boards, planner, templates, archived, search, settings, admin |
| `src/app/(auth)/`, `src/app/auth/` | Sign in, sign up, Google sign-in, sign out |
| `src/app/page.tsx`, `src/app/developers/` | Landing page and API documentation |
| `src/app/api/` | REST API (`v1`), scheduled jobs, files, calendar feed |
| `src/components/ui/core/` | The shared parts: buttons, popups, dropdowns, windows, tabs, fields |
| `src/components/board/`, `shell/`, `admin/` | The board and card, the app frame, the admin panel |
| `src/lib/` | Server code: access checks, storage, AI, dubbing, emails, API |
| `src/styles/` | The new design (one file per area). The `theme-*.css` files and `globals.css` in `src/app/` are the old design and go away step by step |
| `supabase/migrations/` | Every database change, in order. `supabase/tests/` holds the security test |
| `scripts/` | `npm run check` and a small style helper |

## Guides

- `PRODUCTION_UI.md`: the new design, its rules and the state of every phase (read this first)
- `docs/setup.md`: keys and services, Google sign-in included
- `docs/deploy.md`: going live
- `docs/api.md`: the API
- `docs/ui-standard.md`: motion, typography and speed rules
- `docs/history/`: the first plan and research (November 2026), kept for reference

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Runs Rohtrello at http://localhost:3000 |
| `npm run check` | Type check, unused code, secrets (about half a minute) |
| `npm run unused` | Lists files and CSS classes nothing uses (only looks, never deletes) |
| `npm run check:all` | The same plus a production build and the database security test |
| `npm run db:types` | Refreshes the database types after a migration |

## Status (2026-12-26)

Built: boards, cards, files, the 15-day clean-up, API and webhooks, automations,
Power-Ups, notifications, daily digest, AI titles, voice-over, dubbing, admin
panel, Google sign-in (to be switched on).

Open: the last design phase (phones and tablets), the Trello importer, and going live.
