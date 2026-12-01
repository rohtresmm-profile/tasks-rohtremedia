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

## Phase 4.6 (cards, lists, checklists)

| Method | Path | What it does | Who |
|---|---|---|---|
| GET, POST | `/api/v1/cards/{id}/links` | Attachments, links: list / add `{ url, title? }`. Any web link; `kind` is detected (`video` = YouTube or Frame.io, `short` = YouTube Shorts, `link` = anything else). Empty title: the YouTube or Frame.io title is looked up | members / editors and up |
| PATCH, DELETE | `/api/v1/links/{id}` | Change `{ url, title }` or remove | editors and up |
| GET, POST | `/api/v1/cards/{id}/references` | Reference videos (YouTube links only): list / add `{ url, title? }`; empty title = the video's YouTube title. Stored as links with `kind: "reference"` | members / editors and up |
| DELETE | `/api/v1/scripts/{id}` | Remove a script file; the next newest becomes current | editors and up |
| GET, POST | `/api/v1/cards/{id}/scripts` | Script versions, newest first / add `{ body, source: "paste"\|"upload", file_name }` (`.txt` only). Current plus 3 old are kept | members / editors and up |
| POST | `/api/v1/scripts/{id}/restore` | Make an old version current again | editors and up |
| GET, POST | `/api/v1/cards/{id}/checklists` | Checklists with items / add `{ title }` | members / editors and up |
| PATCH, DELETE | `/api/v1/checklists/{id}` | `{ title, hide_checked }` or delete | editors and up |
| POST | `/api/v1/checklists/{id}/items` | `{ text }` | editors and up |
| PATCH, DELETE | `/api/v1/checklist-items/{id}` | `{ text, done, position, due_at, assignee_id }` (assignee must be on the board) or delete | editors and up |
| POST | `/api/v1/checklist-items/{id}/to-card` | Convert to a card placed right below its card; keeps the due date and assignee | editors and up |
| PATCH | `/api/v1/cards/{id}` | Also `{ completed: bool, is_template: bool }` | editors and up |
| PUT, DELETE | `/api/v1/cards/{id}/members/me` | Join or leave a card | editors and up |
| PATCH | `/api/v1/lists/{id}` | Also `{ color, pinned }` (10 colours or null) | managers |
| POST | `/api/v1/lists/{id}/sort` | `{ by: "name"\|"due"\|"created" }`, one-off | editors and up |
| POST | `/api/v1/lists/{id}/copy` | `{ name }`: copies cards (text and checklists only) | managers |
| POST | `/api/v1/lists/{id}/move` | `{ board_id, index }`: within the board or to another board you manage | managers |

Audio uploads are not here yet: they arrive with file storage (Phase 5). Webhooks (Phase 7): `card.completed`, `card.link_added`, `card.script_changed`, `checklist.item_changed`.

## Deleting a card (2026-12-01)

| Method | Path | What it does | Who |
|---|---|---|---|
| DELETE | `/api/v1/cards/{id}` | Deletes the card for good, with everything on it: its database rows (titles, description, script versions, links and reference videos, checklists, labels and members on it, custom field values, comments, activity, file records) and its stored files in R2. Only the line "deleted the card ABC-012" stays in the board log. Cannot be undone | managers, admins |

Webhook (Phase 7): `card.deleted` (`{ card_id, code }`).

## Phase 4.7A (labels)

Labels belong to a board. `color` is one of 30 swatches (`green_dark`, `green`, `green_light`, and the same for `amber`, `orange`, `red`, `violet`, `blue`, `teal`, `lime`, `pink`, `slate`) or `none` (no colour, shown in neutral grey). A label needs a `name`, a colour, or both (`name` up to 40 characters).

| Method | Path | What it does | Who |
|---|---|---|---|
| GET | `/api/v1/boards/{id}/labels` | The board's labels `[{ id, name, color, position }]` | members |
| POST | `/api/v1/boards/{id}/labels` | Create `{ name, color }` | managers, editors |
| PATCH | `/api/v1/labels/{id}` | Change `{ name, color }` | managers, editors |
| GET | `/api/v1/labels/{id}/usage` | `{ cards: n }`, how many cards carry the label | members |
| DELETE | `/api/v1/labels/{id}` | Delete; removed from every card. Returns the deleted label and its card ids so a client can offer Undo | managers, editors |
| POST | `/api/v1/labels/restore` | Undo a delete: `{ id, board_id, name, color, position, card_ids }` (same id; only cards still on that board) | managers, editors |
| GET | `/api/v1/cards/{id}` | Also `labels: [{ id, name, color }]`, so automations read labels in a structured way | members |
| PUT, DELETE | `/api/v1/cards/{id}/labels/{label_id}` | Add or remove a label on a card (the label must belong to the card's board) | managers, editors |
| PATCH | `/api/v1/me` | Also `{ label_patterns: bool }`, colourblind friendly mode (per person, never in webhooks) | the key's owner |

Webhooks (Phase 7): `label.created`, `label.updated`, `label.deleted`, `card.labels_changed` (`{ card_id, added: [label], removed: [label] }`).

## Phase 4.7B (custom fields)

Fields belong to a board and show on every card of it. `type` is one of `text` (up to 1,000 characters), `dropdown` (options with a name and a label colour), `member` (a person on the board), `date`, `checkbox`, `number`. The type never changes after creation. Values are small text and are deleted with their card at expiry.

| Method | Path | What it does | Who |
|---|---|---|---|
| GET | `/api/v1/boards/{id}/fields` | Fields in order `[{ id, name, type, position, show_on_front, required, options: [{ id, name, color }] }]` | members |
| POST | `/api/v1/boards/{id}/fields` | Create `{ name, type }`, or `{ suggested: "status" \| "risk" \| "effort" }`, or `{ defaults: true }` (the default set) | managers |
| PATCH | `/api/v1/fields/{id}` | `{ name, show_on_front, required }` | managers |
| PUT | `/api/v1/boards/{id}/fields/order` | `{ ids: [field_id, ...] }` | managers |
| GET | `/api/v1/fields/{id}/usage` | `{ cards: n }`, cards with a value | members |
| DELETE | `/api/v1/fields/{id}` | Delete the field and its values on every card | managers |
| POST | `/api/v1/fields/{id}/options` | `{ name, color }` | managers |
| PATCH, DELETE | `/api/v1/field-options/{id}` | `{ name, color }` or delete (clears it on cards) | managers |
| PUT | `/api/v1/fields/{id}/options/order` | `{ ids: [...] }` | managers |
| GET | `/api/v1/cards/{id}` | Also `fields: [{ field_id, name, type, value }]` where `value` is text, a number, an ISO date, `true`, `{ option_id, name, color }` or `{ user_id, name }`. This is how automations read Priority, Editor and the rest | members |
| PUT | `/api/v1/cards/{id}/fields/{field_id}` | Set `{ value }` (shape as above: `option_id` for dropdowns, `user_id` for members); `null` clears it | managers, editors |

Webhooks (Phase 7): `field.created`, `field.updated`, `field.deleted`, `card.field_changed` (`{ card_id, field: { id, name, type }, from, to }`).

## Phase 4.7C (comments and activity)

Comments are plain text (links shown as links, up to 5,000 characters). Activity is written by the database for every card change, so app and API changes are logged the same way. Activity stores names, titles and link hosts only: never a full link, file contents, a description or a comment body. Comments and activity are deleted with their card at expiry.

| Method | Path | What it does | Who |
|---|---|---|---|
| GET | `/api/v1/cards/{id}/comments` | Newest first `[{ id, author: { id, name }, body, created_at, edited_at }]` | members |
| POST | `/api/v1/cards/{id}/comments` | `{ body }` | managers, editors |
| PATCH | `/api/v1/comments/{id}` | `{ body }` | the author only |
| DELETE | `/api/v1/comments/{id}` | Delete | the author, or a manager |
| GET | `/api/v1/cards/{id}/activity` | Newest first `[{ id, actor: { id, name } \| null, action, data, at }]`; `?since=` ISO time | members |
| GET | `/api/v1/boards/{id}/activity` | The same log for the whole board; `?since=`, `?limit=` (up to 200) | members |

Action names: `card.create`, `card.copy`, `card.move`, `card.move_board`, `card.titles`, `card.description`, `card.complete`, `card.reopen`, `card.archive`, `card.restore`, `card.due`, `card.render`, `card.published`, `card.label_add`, `card.label_remove`, `card.member_add`, `card.member_remove`, `check.add`, `check.item_add`, `check.item_done`, `check.item_undone`, `check.item_convert`, `card.link_add`, `card.link_remove`, `card.script_add`, `card.script_remove`, `file.add`, `file.replaced`, `file.remove`, `file.expired` (actor `null`: the 15-day rule), `card.field` (`{ field, type, from, to }`), `card.comment`.

Webhooks (Phase 7): `comment.created`, `comment.updated`, `comment.deleted` (with the body only for created and updated).
