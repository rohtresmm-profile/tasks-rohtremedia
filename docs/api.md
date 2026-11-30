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
