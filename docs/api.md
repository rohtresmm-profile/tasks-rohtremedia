# Rohtrello API and webhooks (Phase 7)

For n8n and other bots. Everything is set up in **Admin > Developers**.
The machine-readable description is at `/api/v1/openapi.json`.

## 1. API key

1. Admin > Developers > **Make an API key**. Pick *Read only* or *Read and write*, and
   optionally the boards it may open (none ticked = every board).
2. Copy the key (`rtk_...`) from the yellow box. It is shown once.
3. In n8n, use an **HTTP Request** node with the header
   `Authorization: Bearer rtk_...` (or a "Header Auth" credential).

A key acts as the admin who made it: its changes show in Activity under that
admin's name, and the usual rules apply (only complete cards enter Ready to publish).
Revoke a key in the same place; it stops working at once.
Limit: 120 requests a minute per key (answer 429 above that).

## 2. Endpoints (base: `https://rohtrello.rohtremedia.com/api/v1`, locally `http://localhost:3000/api/v1`)

| Method and path | What it does |
|---|---|
| `GET /` | Checks the key |
| `GET /boards` | Boards the key can open |
| `GET /boards/{id or code}` | A board with its lists |
| `GET /boards/{id or code}/lists` | A board's lists |
| `GET /lists/{id}/cards` | Cards in a list (short form) |
| `GET /cards/{id or code}` | Every field of a card; files come with links valid about an hour |
| `POST /cards` | New card: `{ "list_id", "title", ...fields }` |
| `PATCH /cards/{id or code}` | Change fields: `title`, `title_a/b/c`, `title_chosen`, `thumbnail_chosen`, `description`, `final_render_url` (Frame.io), `published_url` (YouTube), `due_at`, `completed` |
| `POST /cards/{id or code}/move` | `{ "list_id", "position": "top" or "bottom" }` (same board). 409 `not_ready` if it is not complete enough for Ready to publish |
| `POST /cards/{id or code}/published` | `{ "youtube_url" }`: saves the link, moves the card to Done, starts the 15-day rule |
| `POST /cards/{id or code}/files/upload-url` | Step 1 of an upload: `{ "slot": "audio", "name", "type", "bytes" }` gives a signed `upload_url` |
| *(PUT the file bytes to `upload_url` with the given Content-Type)* | Step 2 |
| `POST /cards/{id or code}/files/confirm` | Step 3: `{ "slot", "key", "name", "duration" }` adds it to the card |

Phase 7B (2026-12-15) added:

| Method and path | What it does |
|---|---|
| `GET /cards?board=&list=&q=&label=&member=&due_before=&archived=&limit=` | Find cards (short form) |
| `POST /cards/{card}/archive`, `/restore` | Archive or restore a card |
| `GET, POST /cards/{card}/comments`, `DELETE /cards/{card}/comments/{id}` | Comments (posted as the key's admin) |
| `POST /cards/{card}/checklists` `{ title, items: [] }`, `DELETE /cards/{card}/checklists/{id}` | Checklists |
| `POST /cards/{card}/checklists/{id}/items`, `PATCH, DELETE /cards/{card}/items/{id}` | Checklist items: `text`, `done`, `due_at`, `assignee_id` |
| `PUT, DELETE /cards/{card}/labels/{label}` | Put a board label on a card or take it off |
| `PUT, DELETE /cards/{card}/members/{user}` | Card members (must be on the board) |
| `PUT /cards/{card}/fields/{field}` `{ value }` | Custom field value; `null` clears it |
| `POST /cards/{card}/links` `{ url, title?, reference? }`, `DELETE /cards/{card}/links/{id}` | Attachment links and reference videos |
| `PUT /cards/{card}/script` `{ body, file_name? }` | New script version, becomes the current script |
| `GET /cards/{card}/activity`, `GET /boards/{board}/activity` | Activity log, `?since=&limit=` |
| `GET, POST /boards/{board}/labels` | Board labels / create one |
| `GET /boards/{board}/members` | People who can be put on cards (ids) |
| `GET /boards/{board}/fields` | Custom fields with dropdown options |

Phase 7C (2026-12-16) added, Trello-style:

| Method and path | What it does |
|---|---|
| `GET /me` | The key and the admin it acts as |
| `GET /search?q=` | Boards and cards by text |
| `POST /boards/{board}/lists`, `GET, PATCH /lists/{list}`, `POST /lists/{list}/archive`, `/restore` | Lists: create, read, rename/recolour, archive (empty only), restore |
| `PATCH, DELETE /boards/{board}/labels/{label}` | Change or delete a board label |
| `PATCH /cards/{card}/comments/{id}` | Edit a comment written with the key's admin |
| `POST /cards/{card}/copy` | Copy a card (text, checklists, labels) into a normal list |
| `GET, POST /webhooks`, `GET, PATCH, DELETE /webhooks/{id}` | Webhooks from code; the secret is answered once |

Lists, labels and copies use `public.api_board` / `public.api_card_extra` (migration `20261216100000_api_trello_parity.sql`).

These go through `public.api_do` / `public.api_board` (migration `20261215140000_api_more.sql`), acting as the key's admin like `api_card`.

Slots: `thumb_a`, `thumb_b`, `thumb_c` (one each, 640 px wide minimum), `audio`, `copyright`, `file`.
Errors are JSON: `{ "error": { "code": "...", "message": "..." } }`.
POSTs accept an `Idempotency-Key` header: repeating it within 24 hours returns the first answer and does nothing twice.

Card codes (`TFV-042`) work wherever a card id does. IDs never change; copy them
from Admin > Developers (boards and lists), the card menu (**Copy card ID**) or
the board menu > Export (**Board ID**). `/b/TFV.json` opens a whole board as JSON (admins).

## 3. Webhooks

1. In n8n add a **Webhook** node (POST) and copy its production URL (https).
2. Admin > Developers > **Add a webhook**: paste the URL, tick events, optionally boards.
3. Copy the **signing secret** (`whsec_...`); it is shown once.
4. Press **Send test**: a `ping` event arrives; the delivery log shows the result within a minute.

Events: `card.created`, `card.moved`, `card.ready_to_publish`, `card.completed`,
`card.published`, `card.expiring` (3 days before the 15-day rule deletes it),
`card.expired`, `card.deleted`.

Body:

```json
{
  "id": "delivery id", "event": "card.ready_to_publish", "created_at": "...", "attempt": 1,
  "card": { "id": "...", "code": "TFV-042", "title": "...", "board": {...}, "list": {...}, "path": "/b/TFV?card=42", ... },
  "data": { }
}
```

`card.moved` has `data.from_list` and `data.to_list`. Read the full card with `GET /cards/{card.id}`.

Headers: `X-Rohtrello-Event`, `X-Rohtrello-Delivery`, `X-Rohtrello-Timestamp`,
`X-Rohtrello-Signature: sha256=<hex>`.

**Check the signature** (reject anything else): HMAC-SHA256 of
`<X-Rohtrello-Timestamp>.<raw request body>` with the secret, hex. In an n8n Code node
(turn on "Raw body" in the Webhook node options; not tested here, and where n8n puts the raw body can differ by version, so check the Webhook node's output first):

```js
const crypto = require('crypto');
const ts = $json.headers['x-rohtrello-timestamp'];
const raw = Buffer.from($binary.data.data, 'base64').toString('utf8');
const want = 'sha256=' + crypto.createHmac('sha256', 'whsec_...').update(ts + '.' + raw).digest('hex');
if (want !== $json.headers['x-rohtrello-signature']) throw new Error('Bad signature');
if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) throw new Error('Too old');
return [{ json: JSON.parse(raw) }];
```

Answer with any 2xx within 10 seconds. Anything else is retried after 1, 5 and
30 minutes, then marked failed (press **Try again** in the delivery log).
Webhooks are sent by the database, so they need a public https address: a local
n8n on your own computer cannot be reached (use n8n cloud or a tunnel).

## 4. Example: upload-post when a card is ready

1. Webhook on `card.ready_to_publish`.
2. `GET /cards/{card.id}`: chosen title (`title.text`), description, chosen thumbnail link
   (`thumbnail[thumbnail.chosen].download_url`), `final_render_url`.
3. Send them to upload-post.
4. On success: `POST /cards/{card.id}/published` with the YouTube link.

## 5. Planned, not built yet

The list below was written phase by phase before Phase 7, as the endpoints each
feature should get. Phase 7 and 7B built what is in section 2 (often under
card-scoped paths, e.g. `/cards/{card}/items/{id}` instead of `/checklist-items/{id}`).
Still to do: board creation and settings, stars, inbox and planner, list
management, field and option management, comment editing, copying cards and lists,
deleting cards for good, as are these webhook events:
`board.created`, `card.labels_changed`, `card.members_changed`, `card.due_changed`,
`card.link_added`, `card.script_changed`, `checklist.item_changed`, `label.*`,
`field.*`, `card.field_changed`, `comment.*`. (`/api/v1/me/boards` is `/api/v1/boards`;
`card.completed` and `card.deleted` are built.)

### Phase 4.5A (board shell)

| Method | Path | What it does | Who |
|---|---|---|---|
| GET | `/api/v1/me/boards` | Boards I can open, with `starred` and `visited_at` | the key's owner |
| PUT | `/api/v1/me/stars/{board_id}` | Star a board | the key's owner |
| DELETE | `/api/v1/me/stars/{board_id}` | Unstar a board | the key's owner |
| POST | `/api/v1/boards` | Create a board `{ name, code, client, background, template: "pipeline" \| "empty" }` | admin |

Webhook (Phase 7): `board.created`.

Stars and recent visits are private per person and are never sent in webhooks.

### Phase 4.5B (board menu)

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

### Phase 4.5C (card quick-edit)

| Method | Path | What it does | Who |
|---|---|---|---|
| PUT, DELETE | `/api/v1/cards/{id}/labels/{label_id}` | Add or remove a label | editors and up |
| PUT, DELETE | `/api/v1/cards/{id}/members/{user_id}` | Add or remove a member (must be on the board) | editors and up |
| PATCH | `/api/v1/cards/{id}` | `{ due_at, thumbnail_chosen }` | editors and up |
| POST | `/api/v1/cards/{id}/move` | `{ list_id }`, any board you can edit; new number on another board | editors and up |
| POST | `/api/v1/cards/{id}/copy` | `{ list_id, title }`, text only | editors and up |

Webhooks (Phase 7): `card.labels_changed`, `card.members_changed`, `card.due_changed`, `card.moved` (now also between boards, with `from_board`).

### Phase 4.5D (inbox and planner)

| Method | Path | What it does | Who |
|---|---|---|---|
| GET, POST | `/api/v1/me/inbox` | My inbox items / add one | the key's owner |
| PATCH, DELETE | `/api/v1/me/inbox/{id}` | Archive, restore, delete | the key's owner |
| POST | `/api/v1/me/inbox/{id}/to-list` | `{ list_id }`: becomes a card | the key's owner (editor on that board) |
| GET | `/api/v1/planner?from=&to=` | Cards with a due date in a range | members |

Inbox items are private and are never sent in webhooks.

### Phase 4.6 (cards, lists, checklists)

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

File uploads (Phase 5, done) go through the app, not this API yet. Webhooks (Phase 7): `card.completed`, `card.link_added`, `card.script_changed`, `checklist.item_changed`.

### Deleting a card (2026-12-01)

| Method | Path | What it does | Who |
|---|---|---|---|
| DELETE | `/api/v1/cards/{id}` | Deletes the card for good, with everything on it: its database rows (titles, description, script versions, links and reference videos, checklists, labels and members on it, custom field values, comments, activity, file records) and its stored files in R2. Only the line "deleted the card ABC-012" stays in the board log. Cannot be undone | managers, admins |

Webhook (Phase 7): `card.deleted` (`{ card_id, code }`).

### Phase 4.7A (labels)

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

### Phase 4.7B (custom fields)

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

### Phase 4.7C (comments and activity)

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
