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
        "Failed deliveries are retried after 1, 5 and 30 minutes.",
    },
    servers: [{ url: `${origin}/api/v1` }],
    security: [{ apiKey: [] }],
    paths: {
      "/": { get: { summary: "Check a key", responses: { "200": { description: "Key name, scope and boards" }, ...errors } } },
      "/boards": { get: { summary: "Boards the key can open", responses: { "200": { description: "Boards" }, ...errors } } },
      "/boards/{board}": { get: { summary: "A board with its lists", parameters: [boardParam], responses: { "200": { description: "Board" }, ...errors } } },
      "/boards/{board}/lists": { get: { summary: "A board's open lists", parameters: [boardParam], responses: { "200": { description: "Lists" }, ...errors } } },
      "/lists/{list}/cards": {
        get: { summary: "Open cards in a list (short form)", parameters: [{ name: "list", in: "path", required: true, schema: { type: "string", format: "uuid" } }], responses: { "200": { description: "Cards" }, ...errors } },
      },
      "/cards": {
        post: {
          summary: "Create a card (write key)", parameters: [idem],
          requestBody: { required: true, ...json({ allOf: [{ type: "object", required: ["list_id", "title"], properties: { list_id: { type: "string", format: "uuid" } } }, ref("CardPatch")] }) },
          responses: { "201": { description: "Created", ...json({ type: "object", properties: { card: ref("Card") } }) }, ...errors },
        },
      },
      "/cards/{card}": {
        get: { summary: "Every field of a card", parameters: [cardParam], responses: cardAnswer },
        patch: { summary: "Change fields (write key)", parameters: [cardParam], requestBody: { required: true, ...json(ref("CardPatch")) }, responses: cardAnswer },
      },
      "/cards/{card}/move": {
        post: {
          summary: "Move to another list on the same board (write key)", parameters: [cardParam, idem],
          description: "Moving into Ready to publish answers 409 not_ready with the missing parts when the card is not complete.",
          requestBody: { required: true, ...json({ type: "object", required: ["list_id"], properties: { list_id: { type: "string", format: "uuid" }, position: { oneOf: [{ enum: ["top", "bottom"] }, { type: "number" }] } } }) },
          responses: { ...cardAnswer, "409": { description: "Not ready to publish", ...json(ref("Error")) } },
        },
      },
      "/cards/{card}/published": {
        post: {
          summary: "Mark as published (write key)", parameters: [cardParam, idem],
          description: "Saves the YouTube link and moves the card to the Done list (or marks it complete), which starts the 15-day rule.",
          requestBody: { required: true, ...json({ type: "object", required: ["youtube_url"], properties: { youtube_url: { type: "string", format: "uri" } } }) },
          responses: cardAnswer,
        },
      },
      "/cards/{card}/files/upload-url": {
        post: {
          summary: "Step 1 of a file upload: a signed PUT link (write key)", parameters: [cardParam],
          requestBody: { required: true, ...json({ type: "object", required: ["slot", "name", "type", "bytes"], properties: { slot: ref("Slot"), name: { type: "string" }, type: { type: "string", example: "audio/mpeg" }, bytes: { type: "integer" } } }) },
          responses: { "200": { description: "PUT the file bytes to upload_url with the given Content-Type, then confirm", ...json({ type: "object", properties: { method: { type: "string" }, upload_url: { type: "string" }, headers: { type: "object" }, key: { type: "string" }, expires_in: { type: "integer" } } }) }, ...errors },
        },
      },
      "/cards/{card}/files/confirm": {
        post: {
          summary: "Step 2 of a file upload: add the uploaded file to the card (write key)", parameters: [cardParam, idem],
          requestBody: { required: true, ...json({ type: "object", required: ["slot", "key", "name"], properties: { slot: ref("Slot"), key: { type: "string" }, name: { type: "string" }, duration: { type: "number", description: "seconds, audio" }, width: { type: "integer" }, height: { type: "integer" } } }) },
          responses: { "201": { description: "Added", ...json({ type: "object", properties: { file_id: { type: "string" }, card: ref("Card") } }) }, ...errors, "409": { description: "The file has not arrived", ...json(ref("Error")) } },
        },
      },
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
