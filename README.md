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
| 4.6 | Trello-style cards and lists: one Attachments section (links with YouTube and Frame.io titles, scripts), checklists, list menu (colour, pin, sort, copy, move), card header and ⋯ menu, complete tick, calendar, archive with Undo | Done; migrations applied |
| 4.7 | Labels (30 colours, edit, delete with Undo, colourblind mode), custom fields (Text, Dropdown, Member, Date, Checkbox, Number), comments and activity | Built. 4.7A migration applied; 4.7B and 4.7C migrations (`20261201130000_custom_fields.sql`, `20261201140000_comments_activity.sql`) waiting for approval. Phase 4 is complete once they are applied and tested |
| 5 | File uploads (Cloudflare R2) | Next |
| 6 | 15-day clean-up | Core built early: complete, Done or archived cards (and archived lists) are deleted after 15 days by an hourly database job; Keep extends twice. Digest and ZIP export remain |
| 7-11 | API and webhooks, automations, UI polish, Trello importer, pilot | Later |
