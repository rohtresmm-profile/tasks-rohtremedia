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
