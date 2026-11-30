# Rohtrello API (planned)

The REST API (`/api/v1`, API keys, signed webhooks) is built in **Phase 7**.
Until then this file lists the endpoints each feature will get, so automations
can be planned. Every endpoint will apply the same permissions as the app.

## Phase 4.5A (board shell)

| Method | Path | What it does | Who |
|---|---|---|---|
| GET | `/api/v1/me/boards` | Boards I can open, with `starred` and `visited_at` | the key's owner |
| PUT | `/api/v1/me/stars/{board_id}` | Star a board | the key's owner |
| DELETE | `/api/v1/me/stars/{board_id}` | Unstar a board | the key's owner |
| POST | `/api/v1/boards` | Create a board `{ name, code, client, background, template: "pipeline" \| "empty" }` | admin |

Webhook (Phase 7): `board.created`.

Stars and recent visits are private per person and are never sent in webhooks.

## Phase 4.5B (board menu)

| Method | Path | What it does | Who |
|---|---|---|---|
| PATCH | `/api/v1/boards/{id}` | `{ name, description }` | managers, admins |
| POST | `/api/v1/boards/{id}/close` / `/reopen` | Close or reopen (nothing is deleted) | managers, admins |
| POST | `/api/v1/boards/{id}/copy` | `{ name, code, with_cards }`, text and structure only | admin |
| PUT | `/api/v1/boards/{id}/template` | `{ is_template }` | admin |
| GET | `/api/v1/boards/{id}/labels` | Labels of a board | members |
| POST, PATCH, DELETE | `/api/v1/labels/{id}` | Create, rename or recolour, delete a label | editors and up |
| GET | `/api/v1/boards/{id}/activity` | Latest 60 activity rows | members |
| GET | `/api/v1/boards/{id}/archived` | Archived cards and lists | members |
| POST | `/api/v1/lists/{id}/restore` | Restore an archived list | managers |
| DELETE | `/api/v1/cards/{id}` | Delete an archived card for good | managers |
| GET | `/b/{CODE}/export?format=json\|csv` | Already live (browser session); the API gets the same | members |

## Phase 4.5C (card quick-edit)

| Method | Path | What it does | Who |
|---|---|---|---|
| PUT, DELETE | `/api/v1/cards/{id}/labels/{label_id}` | Add or remove a label | editors and up |
| PUT, DELETE | `/api/v1/cards/{id}/members/{user_id}` | Add or remove a member (must be on the board) | editors and up |
| PATCH | `/api/v1/cards/{id}` | `{ due_at, thumbnail_chosen }` | editors and up |
| POST | `/api/v1/cards/{id}/move` | `{ list_id }`, any board you can edit; new number on another board | editors and up |
| POST | `/api/v1/cards/{id}/copy` | `{ list_id, title }`, text only | editors and up |

Webhooks (Phase 7): `card.labels_changed`, `card.members_changed`, `card.due_changed`, `card.moved` (now also between boards, with `from_board`).

## Phase 4.5D (inbox and planner)

| Method | Path | What it does | Who |
|---|---|---|---|
| GET, POST | `/api/v1/me/inbox` | My inbox items / add one | the key's owner |
| PATCH, DELETE | `/api/v1/me/inbox/{id}` | Archive, restore, delete | the key's owner |
| POST | `/api/v1/me/inbox/{id}/to-list` | `{ list_id }`: becomes a card | the key's owner (editor on that board) |
| GET | `/api/v1/planner?from=&to=` | Cards with a due date in a range | members |

Inbox items are private and are never sent in webhooks.
