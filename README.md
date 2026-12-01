# Rohtrello by RohTre Media (tasks.rohtremedia.com)

Video task boards for RohTre Media (tasks.rohtremedia.com): boards per client,
lists as stages, one fixed YouTube video card per video, files on Cloudflare R2,
cards deleted 15 days after Done, and an API for our automations.

- Plan: `RESEARCH_REPORT.md`, `PROJECT_DEVELOPMENT.md`, `BUILD_PROMPT.md`
- Setup: `docs/setup.md`
- Stack: Next.js 16 · Supabase · Cloudflare R2 · Vercel
- API (planned endpoints, built in Phase 7): `docs/api.md`

## Status (2026-11-30)

| Phase | What | Status |
|---|---|---|
| 1-2 | Foundation, invite-only logins, roles | Done |
| 3 | Live boards, lists, cards, drag and drop, search | Done |
| 4 | The video card and the Ready gate | Done |
| 4.5 | Trello-style shell: dock, Switch boards, Create board, board menu, card quick-edit, labels, members, due dates, Inbox, Planner | Built, migrations applied; awaiting manual test |
| 4.6 | Trello-style cards and lists: Videos and Shorts (Frame.io links), Audio (UI), Script versions, checklists, list menu (colour, pin, sort, copy, move), card header and ⋯ menu, archive with Undo | Built; migration `20261130200000_cards_lists_checklists.sql` waiting for approval |
| 4.7 | Labels (30 colours, edit, delete with Undo, colourblind mode), custom fields, comments and activity | 4.7A labels built; migration `20261201120000_labels_palette.sql` waiting for approval. 4.7B custom fields and 4.7C comments and activity next |
| 5 | File uploads (Cloudflare R2) | After 4.7 |
| 6-11 | 15-day clean-up, API and webhooks, automations, UI polish, Trello importer, pilot | Later |
