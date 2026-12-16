// Phase 7: the OpenAPI description served at /api/v1/openapi.json.
// Keep it in step with src/app/api/v1 when an endpoint changes.

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: unknown) => ({ content: { "application/json": { schema } } });
const errors = {
  "400": { description: "Invalid input", ...json(ref("Error")) },
  "401": { description: "Missing or wrong API key", ...json(ref("Error")) },
  "403": { description: "The key may not do this", ...json(ref("Error")) },
  "404": { description: "Not found, or outside the key's boards", ...json(ref("Error")) },
  "429": { description: "Over 120 requests a minute", ...json(ref("Error")) },
};
const cardParam = { name: "card", in: "path", required: true, description: "Card id (UUID) or card code like TFV-042", schema: { type: "string" } };
const boardParam = { name: "board", in: "path", required: true, description: "Board id (UUID) or board code like TFV", schema: { type: "string" } };
const idem = { name: "Idempotency-Key", in: "header", required: false, description: "Repeat-safe POST: the same key within 24 hours returns the first answer", schema: { type: "string" } };
const cardAnswer = { "200": { description: "The card", ...json({ type: "object", properties: { card: ref("Card") } }) }, ...errors };
const idParam = (what: string, name = "id") => ({ name, in: "path", required: true, description: `${what} id`, schema: { type: "string", format: "uuid" } });
const since = { name: "since", in: "query", required: false, description: "Only rows after this ISO time", schema: { type: "string", format: "date-time" } };
const limit = { name: "limit", in: "query", required: false, description: "1 to 200 (default 100)", schema: { type: "integer" } };
const done = { "200": { description: "{ deleted: true }" }, ...errors };
const listParam = { name: "list", in: "path", required: true, description: "List id", schema: { type: "string", format: "uuid" } };
const nullable = (type: string, extra: Record<string, unknown> = {}) => ({ type: [type, "null"], ...extra });

export function openApi(origin: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Rohtrello API",
      version: "1.0.0",
      description:
        "RohTre Media's production board. Make a key in Admin > Developers and send it as `Authorization: Bearer rtk_...`. " +
        "A key acts as the admin who made it. Read keys can only GET; write keys can also change cards. 120 requests a minute per key. " +
        "Webhooks: every request carries X-Rohtrello-Event, X-Rohtrello-Delivery, X-Rohtrello-Timestamp and " +
        "X-Rohtrello-Signature = \"sha256=\" + hex HMAC-SHA256 of \"<timestamp>.<raw body>\" with the webhook secret. " +
        "Events: card.created, card.moved, card.ready_to_publish, card.completed, card.published, card.expiring, card.expired, card.deleted (and ping). " +
        "Full guide with n8n, Python and AI agent examples: " + origin + "/developers. " +
        "Failed deliveries are retried after 1, 5 and 30 minutes.",
    },
    servers: [{ url: `${origin}/api/v1` }],
    security: [{ apiKey: [] }],
    paths: {
      "/": { get: { tags: ["Basics"], summary: "Check a key", responses: { "200": { description: "Key name, scope and boards" }, ...errors } } },
      "/boards": { get: { tags: ["Boards"], summary: "Boards the key can open", responses: { "200": { description: "Boards" }, ...errors } } },
      "/boards/{board}": { get: { tags: ["Boards"], summary: "A board with its lists", parameters: [boardParam], responses: { "200": { description: "Board" }, ...errors } } },
      "/boards/{board}/lists": {
        get: { tags: ["Lists"], summary: "A board's lists", parameters: [boardParam, { name: "archived", in: "query", description: "true: archived lists", schema: { type: "boolean" } }], responses: { "200": { description: "{ board_id, lists: [{ id, name, kind, position, color }] }" }, ...errors } },
        post: { tags: ["Lists"], summary: "Create a list (write key)", parameters: [boardParam, idem],
          requestBody: { required: true, ...json({ type: "object", required: ["name"], properties: { name: { type: "string", maxLength: 60 }, position: { enum: ["top", "bottom"], default: "bottom" } } }) },
          responses: { "201": { description: "{ list }" }, ...errors } },
      },
      "/lists/{list}": {
        get: { tags: ["Lists"], summary: "One list", parameters: [listParam], responses: { "200": { description: "{ list }" }, ...errors } },
        patch: { tags: ["Lists"], summary: "Rename or recolour a list (write key)", parameters: [listParam],
          requestBody: { required: true, ...json({ type: "object", properties: { name: { type: "string", maxLength: 60 }, color: { type: ["string", "null"], description: "green, amber, orange, red, violet, blue, teal, lime, pink, slate or null" } } }) },
          responses: { "200": { description: "{ list }" }, ...errors } },
      },
      "/lists/{list}/archive": { post: { tags: ["Lists"], summary: "Archive an empty list (write key)", parameters: [listParam], responses: { "200": { description: "{ list }" }, ...errors } } },
      "/lists/{list}/restore": { post: { tags: ["Lists"], summary: "Restore an archived list (write key)", parameters: [listParam], responses: { "200": { description: "{ list }" }, ...errors } } },
      "/lists/{list}/cards": {
        get: { tags: ["Lists"], summary: "Open cards in a list (short form)", parameters: [{ name: "list", in: "path", required: true, schema: { type: "string", format: "uuid" } }], responses: { "200": { description: "Cards" }, ...errors } },
      },
      "/cards": {
        get: {
          tags: ["Cards"], summary: "Find cards (short form)",
          parameters: [
            { name: "board", in: "query", schema: { type: "string" }, description: "Board id or code" },
            { name: "list", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "q", in: "query", schema: { type: "string" }, description: "Text in a title or the description" },
            { name: "label", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "member", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "due_before", in: "query", schema: { type: "string", format: "date-time" } },
            { name: "archived", in: "query", schema: { type: "boolean" }, description: "true: archived cards only" },
            { name: "limit", in: "query", schema: { type: "integer" }, description: "1 to 200 (default 50), most recently changed first" },
          ],
          responses: { "200": { description: "{ cards: [...] }" }, ...errors },
        },
        post: {
          tags: ["Cards"], summary: "Create a card (write key)", parameters: [idem],
          requestBody: { required: true, ...json({ allOf: [{ type: "object", required: ["list_id", "title"], properties: { list_id: { type: "string", format: "uuid" } } }, ref("CardPatch")] }) },
          responses: { "201": { description: "Created", ...json({ type: "object", properties: { card: ref("Card") } }) }, ...errors },
        },
      },
      "/cards/{card}": {
        get: { tags: ["Cards"], summary: "Every field of a card", parameters: [cardParam], responses: cardAnswer },
        patch: { tags: ["Cards"], summary: "Change fields (write key)", parameters: [cardParam], requestBody: { required: true, ...json(ref("CardPatch")) }, responses: cardAnswer },
      },
      "/cards/{card}/move": {
        post: {
          tags: ["Cards"], summary: "Move to another list on the same board (write key)", parameters: [cardParam, idem],
          description: "Moving into Ready to publish answers 409 not_ready with the missing parts when the card is not complete.",
          requestBody: { required: true, ...json({ type: "object", required: ["list_id"], properties: { list_id: { type: "string", format: "uuid" }, position: { oneOf: [{ enum: ["top", "bottom"] }, { type: "number" }] } } }) },
          responses: { ...cardAnswer, "409": { description: "Not ready to publish", ...json(ref("Error")) } },
        },
      },
      "/cards/{card}/published": {
        post: {
          tags: ["Cards"], summary: "Mark as published (write key)", parameters: [cardParam, idem],
          description: "Saves the YouTube link and moves the card to the Done list (or marks it complete), which starts the 15-day rule.",
          requestBody: { required: true, ...json({ type: "object", required: ["youtube_url"], properties: { youtube_url: { type: "string", format: "uri" } } }) },
          responses: cardAnswer,
        },
      },
      "/cards/{card}/files/upload-url": {
        post: {
          tags: ["Files"], summary: "Step 1 of a file upload: a signed PUT link (write key)", parameters: [cardParam],
          requestBody: { required: true, ...json({ type: "object", required: ["slot", "name", "type", "bytes"], properties: { slot: ref("Slot"), name: { type: "string" }, type: { type: "string", example: "audio/mpeg" }, bytes: { type: "integer" } } }) },
          responses: { "200": { description: "PUT the file bytes to upload_url with the given Content-Type, then confirm", ...json({ type: "object", properties: { method: { type: "string" }, upload_url: { type: "string" }, headers: { type: "object" }, key: { type: "string" }, expires_in: { type: "integer" } } }) }, ...errors },
        },
      },
      "/cards/{card}/files/confirm": {
        post: {
          tags: ["Files"], summary: "Step 2 of a file upload: add the uploaded file to the card (write key)", parameters: [cardParam, idem],
          requestBody: { required: true, ...json({ type: "object", required: ["slot", "key", "name"], properties: { slot: ref("Slot"), key: { type: "string" }, name: { type: "string" }, duration: { type: "number", description: "seconds, audio" }, width: { type: "integer" }, height: { type: "integer" } } }) },
          responses: { "201": { description: "Added", ...json({ type: "object", properties: { file_id: { type: "string" }, card: ref("Card") } }) }, ...errors, "409": { description: "The file has not arrived", ...json(ref("Error")) } },
        },
      },
      "/boards/{board}/labels": {
        get: { tags: ["Boards"], summary: "The board's labels", parameters: [boardParam], responses: { "200": { description: "{ labels: [{ id, name, color, position }] }" }, ...errors } },
        post: { tags: ["Boards"], summary: "Create a label (write key)", parameters: [boardParam, idem],
          requestBody: { required: true, ...json({ type: "object", properties: { name: { type: "string", maxLength: 40 }, color: { type: "string", example: "blue", description: "none, or green/amber/orange/red/violet/blue/teal/lime/pink/slate, also with _dark or _light" } } }) },
          responses: { "201": { description: "{ label }" }, ...errors } },
      },
      "/boards/{board}/labels/{label}": {
        patch: { tags: ["Labels and members"], summary: "Rename or recolour a board label (write key)", parameters: [boardParam, idParam("Label", "label")],
          requestBody: { required: true, ...json({ type: "object", properties: { name: { type: "string", maxLength: 40 }, color: { type: "string" } } }) }, responses: { "200": { description: "{ label }" }, ...errors } },
        delete: { tags: ["Labels and members"], summary: "Delete a board label; it leaves every card (write key)", parameters: [boardParam, idParam("Label", "label")], responses: done },
      },
      "/boards/{board}/members": { get: { tags: ["Boards"], summary: "People who can be put on the board's cards (ids for members, assignees, member fields)", parameters: [boardParam], responses: { "200": { description: "{ members: [{ id, name, email, role }] }" }, ...errors } } },
      "/boards/{board}/fields": { get: { tags: ["Boards"], summary: "The board's custom fields, with dropdown options", parameters: [boardParam], responses: { "200": { description: "{ fields: [{ id, name, type, required, show_on_front, options? }] }" }, ...errors } } },
      "/boards/{board}/activity": { get: { tags: ["Boards"], summary: "The board's activity log, newest first", parameters: [boardParam, since, limit], responses: { "200": { description: "{ activity: [{ id, action, data, at, card_id, actor }] }" }, ...errors } } },
      "/cards/{card}/archive": { post: { tags: ["Cards"], summary: "Archive a card (write key)", parameters: [cardParam], responses: cardAnswer } },
      "/cards/{card}/restore": { post: { tags: ["Cards"], summary: "Restore an archived card (write key)", parameters: [cardParam], responses: cardAnswer } },
      "/cards/{card}/comments": {
        get: { tags: ["Comments"], summary: "Comments, newest first", parameters: [cardParam], responses: { "200": { description: "{ comments: [{ id, body, created_at, edited_at, author }] }" }, ...errors } },
        post: { tags: ["Comments"], summary: "Post a comment (write key)", description: "Posted under the name of the admin who made the key. @mentions notify people as in the app.", parameters: [cardParam, idem],
          requestBody: { required: true, ...json({ type: "object", required: ["body"], properties: { body: { type: "string", maxLength: 5000 } } }) }, responses: { "201": { description: "{ comment }" }, ...errors } },
      },
      "/cards/{card}/comments/{id}": {
        patch: { tags: ["Comments"], summary: "Edit a comment written with this key's admin (write key)", parameters: [cardParam, idParam("Comment")],
          requestBody: { required: true, ...json({ type: "object", required: ["body"], properties: { body: { type: "string", maxLength: 5000 } } }) }, responses: { "200": { description: "{ updated: true }" }, ...errors } },
        delete: { tags: ["Comments"], summary: "Delete a comment (write key)", parameters: [cardParam, idParam("Comment")], responses: done },
      },
      "/cards/{card}/checklists": {
        post: { tags: ["Checklists"], summary: "Add a checklist, optionally with items (write key)", parameters: [cardParam, idem],
          requestBody: { required: true, ...json({ type: "object", properties: { title: { type: "string", maxLength: 120, default: "Checklist" }, items: { type: "array", maxItems: 50, items: { type: "string", maxLength: 500 } } } }) },
          responses: { "201": { description: "{ checklist_id, card }" }, ...errors } },
      },
      "/cards/{card}/checklists/{id}": { delete: { tags: ["Checklists"], summary: "Delete a checklist with its items (write key)", parameters: [cardParam, idParam("Checklist")], responses: done } },
      "/cards/{card}/checklists/{id}/items": {
        post: { tags: ["Checklists"], summary: "Add an item (write key)", parameters: [cardParam, idParam("Checklist"), idem], requestBody: { required: true, ...json({ allOf: [ref("Item"), { required: ["text"] }] }) }, responses: { "201": { description: "{ item_id }" }, ...errors } },
      },
      "/cards/{card}/items/{id}": {
        patch: { tags: ["Checklists"], summary: "Change an item: tick it, rename, due date, assignee (write key)", parameters: [cardParam, idParam("Item")], requestBody: { required: true, ...json(ref("Item")) }, responses: { "200": { description: "{ updated: true }" }, ...errors } },
        delete: { tags: ["Checklists"], summary: "Delete an item (write key)", parameters: [cardParam, idParam("Item")], responses: done },
      },
      "/cards/{card}/labels/{label}": {
        put: { tags: ["Labels and members"], summary: "Put a board label on the card (write key)", parameters: [cardParam, idParam("Label", "label")], responses: cardAnswer },
        delete: { tags: ["Labels and members"], summary: "Take a label off the card (write key)", parameters: [cardParam, idParam("Label", "label")], responses: cardAnswer },
      },
      "/cards/{card}/members/{user}": {
        put: { tags: ["Labels and members"], summary: "Add a person to the card; they must be on the board (write key)", parameters: [cardParam, idParam("User", "user")], responses: cardAnswer },
        delete: { tags: ["Labels and members"], summary: "Remove a person from the card (write key)", parameters: [cardParam, idParam("User", "user")], responses: cardAnswer },
      },
      "/cards/{card}/fields/{field}": {
        put: { tags: ["Cards"], summary: "Set a custom field value (write key)", description: "text: string; number: number; date: ISO time; checkbox: true/false; dropdown: option id; member: user id. null clears it.", parameters: [cardParam, idParam("Field", "field")],
          requestBody: { required: true, ...json({ type: "object", required: ["value"], properties: { value: { type: ["string", "number", "boolean", "null"] } } }) }, responses: cardAnswer },
      },
      "/cards/{card}/links": {
        post: { tags: ["Cards"], summary: "Attach a link, or add a reference video (write key)", parameters: [cardParam, idem],
          requestBody: { required: true, ...json({ type: "object", required: ["url"], properties: { url: { type: "string", format: "uri" }, title: { type: "string", maxLength: 120 }, reference: { type: "boolean", description: "true: a YouTube reference video" } } }) },
          responses: { "201": { description: "{ link_id, card }" }, ...errors } },
      },
      "/cards/{card}/links/{id}": { delete: { tags: ["Cards"], summary: "Remove a link (write key)", parameters: [cardParam, idParam("Link")], responses: done } },
      "/cards/{card}/script": {
        put: { tags: ["Cards"], summary: "Save a new script version; it becomes the current script (write key)", parameters: [cardParam],
          requestBody: { required: true, ...json({ type: "object", required: ["body"], properties: { body: { type: "string", maxLength: 200000 }, file_name: { type: "string" } } }) }, responses: cardAnswer },
      },
      "/cards/{card}/copy": {
        post: { tags: ["Cards"], summary: "Copy a card: text, checklists and labels (write key)", parameters: [cardParam, idem],
          requestBody: { required: false, ...json({ type: "object", properties: { list_id: { type: "string", format: "uuid", description: "a normal list on the same board (default: the card's list)" }, title: { type: "string", maxLength: 200 } } }) },
          responses: { "201": { description: "{ card }" }, ...errors } },
      },
      "/search": { get: { tags: ["Search"], summary: "Find boards and cards by text", parameters: [{ name: "q", in: "query", required: true, schema: { type: "string" }, description: "At least 2 characters" }, { name: "limit", in: "query", schema: { type: "integer" }, description: "1 to 100 (default 20)" }], responses: { "200": { description: "{ boards: [...], cards: [...] }" }, ...errors } } },
      "/me": { get: { tags: ["Basics"], summary: "The key and the admin it acts as", responses: { "200": { description: "{ key, acts_as }" }, ...errors } } },
      "/webhooks": {
        get: { tags: ["Webhooks"], summary: "List webhooks (secrets are never shown)", responses: { "200": { description: "{ webhooks: [...] }" }, ...errors } },
        post: { tags: ["Webhooks"], summary: "Register a webhook; answers with its signing secret once (write key)", parameters: [idem],
          requestBody: { required: true, ...json({ type: "object", required: ["name", "url", "events"], properties: { name: { type: "string", maxLength: 60 }, url: { type: "string", format: "uri", description: "https, no # part" }, events: { type: "array", items: { type: "string" }, description: "card.created, card.moved, card.ready_to_publish, card.completed, card.published, card.expiring, card.expired, card.deleted" }, board_ids: { type: ["array", "null"], items: { type: "string" }, description: "null or missing: every board" } } }) },
          responses: { "201": { description: "{ webhook, secret }" }, ...errors } },
      },
      "/webhooks/{id}": {
        get: { tags: ["Webhooks"], summary: "One webhook", parameters: [idParam("Webhook")], responses: { "200": { description: "{ webhook }" }, ...errors } },
        patch: { tags: ["Webhooks"], summary: "Switch a webhook on or off (write key)", parameters: [idParam("Webhook")], requestBody: { required: true, ...json({ type: "object", required: ["active"], properties: { active: { type: "boolean" } } }) }, responses: { "200": { description: "{ webhook }" }, ...errors } },
        delete: { tags: ["Webhooks"], summary: "Delete a webhook (write key)", parameters: [idParam("Webhook")], responses: done },
      },
      "/cards/{card}/activity": { get: { tags: ["Cards"], summary: "The card's activity log, newest first", parameters: [cardParam, since, limit], responses: { "200": { description: "{ activity: [...] }" }, ...errors } } },
    },
    components: {
      securitySchemes: { apiKey: { type: "http", scheme: "bearer", description: "rtk_... key from Admin > Developers" } },
      schemas: {
        Error: { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } } } } },
        Slot: { enum: ["thumb_a", "thumb_b", "thumb_c", "audio", "copyright", "file"] },
        CardPatch: {
          type: "object", additionalProperties: false,
          properties: {
            title: nullable("string", { description: "The chosen title (title A if none is chosen)" }),
            title_a: nullable("string"), title_b: nullable("string"), title_c: nullable("string"),
            title_chosen: { enum: ["a", "b", "c", null] }, thumbnail_chosen: { enum: ["a", "b", "c", null] },
            description: nullable("string"), final_render_url: nullable("string", { format: "uri" }), published_url: nullable("string", { format: "uri" }),
            due_at: nullable("string", { format: "date-time" }), completed: { type: "boolean" },
          },
        },
        Item: { type: "object", properties: { text: { type: "string", maxLength: 500 }, done: { type: "boolean" }, due_at: nullable("string", { format: "date-time" }), assignee_id: nullable("string", { format: "uuid" }) } },
        File: { type: "object", properties: { id: { type: "string" }, name: { type: "string" }, mime: { type: "string" }, bytes: { type: "integer" }, url: nullable("string"), download_url: nullable("string") } },
        Card: {
          type: "object",
          properties: {
            id: { type: "string" }, code: { type: "string", example: "TFV-042" }, number: { type: "integer" }, path: { type: "string" },
            board: { type: "object" }, list: { type: "object" },
            title: { type: "object", properties: { a: nullable("string"), b: nullable("string"), c: nullable("string"), chosen: nullable("string"), text: nullable("string") } },
            thumbnail: { type: "object", properties: { a: { oneOf: [ref("File"), { type: "null" }] }, b: { oneOf: [ref("File"), { type: "null" }] }, c: { oneOf: [ref("File"), { type: "null" }] }, chosen: nullable("string") } },
            description: { type: "string" }, script: { type: "string" },
            audio: { type: "array", items: ref("File") }, copyright: { type: "array", items: ref("File") }, files: { type: "array", items: ref("File") },
            url_expires_at: { type: "string", format: "date-time", description: "File links work until about this time" },
            final_render_url: nullable("string"), published_url: nullable("string"),
            status: { type: "object", properties: { ready_to_publish: { type: "boolean" }, missing: { type: "array", items: { type: "string" } }, expires_at: nullable("string") } },
          },
        },
      },
    },
  };
}
