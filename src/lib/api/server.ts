import "server-only";

// Phase 7: the public API (/api/v1) behind API keys.
//   - Keys look like rtk_<40 hex>. Only their SHA-256 is stored (api_keys).
//   - A key acts as the admin who made it; writes go through public.api_card
//     so activity, automations and the Ready-to-publish gate work as usual.
//   - Scope "read" or "write"; optionally limited to some boards.
//   - 120 requests a minute per key (public.api_hit).
//   - POST requests may send an Idempotency-Key header: a repeat with the same
//     key within 24 hours gets the first answer again, nothing runs twice.
// Every response is JSON. Errors: { "error": { "code", "message" } }.
import { createHash, randomBytes } from "node:crypto";
import type { Json } from "@/lib/database.types";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const API_RATE_PER_MINUTE = 120;
export type Scope = "read" | "write";
export type ApiKey = { id: string; name: string; scope: Scope; boardIds: string[] | null; ownerId: string };

export const newApiKey = () => `rtk_${randomBytes(20).toString("hex")}`;
export const newWebhookSecret = () => `whsec_${randomBytes(24).toString("hex")}`;
export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export const ok = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });
export const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status, headers: HEADERS });

/** Checks the Authorization header and the rate limit. */
export async function apiAuth(request: Request, need: Scope): Promise<ApiKey> {
  const m = /^Bearer\s+(rtk_[0-9a-f]{40})\s*$/i.exec(request.headers.get("authorization") ?? "");
  if (!m) throw new ApiError(401, "unauthorized", "Send your API key as: Authorization: Bearer rtk_...");
  const db = supabaseAdmin();
  const { data: k } = await db.from("api_keys")
    .select("id, name, scope, board_ids, owner_id, revoked_at, owner:profiles!api_keys_owner_id_fkey(is_owner, suspended_at)")
    .eq("key_hash", hashKey(m[1].toLowerCase())).maybeSingle();
  if (!k || k.revoked_at) throw new ApiError(401, "unauthorized", "This API key is not valid or was revoked.");
  const owner = k.owner as unknown as { is_owner: boolean; suspended_at: string | null } | null;
  if (!owner?.is_owner || owner.suspended_at) throw new ApiError(403, "forbidden", "The admin who made this key is no longer an active admin.");
  if (need === "write" && k.scope !== "write") throw new ApiError(403, "forbidden", "This key can only read. Make a key with write access.");
  const { data: allowed } = await db.rpc("api_hit", { p_key: k.id, p_limit: API_RATE_PER_MINUTE });
  if (allowed === false) throw new ApiError(429, "rate_limited", `More than ${API_RATE_PER_MINUTE} requests this minute. Wait a moment.`);
  return { id: k.id, name: k.name, scope: k.scope as Scope, boardIds: k.board_ids, ownerId: k.owner_id };
}

/** Is this board inside the key's boards? */
export const keyAllows = (key: ApiKey, boardId: string) => !key.boardIds || key.boardIds.includes(boardId);
export function assertBoard(key: ApiKey, boardId: string) {
  if (!keyAllows(key, boardId)) throw new ApiError(404, "not_found", "Not found, or this key cannot open that board.");
}

/** A card by its id (UUID) or its code (TEST-013). Returns the id and board. */
export async function findCard(ref: string, key: ApiKey): Promise<{ id: string; boardId: string }> {
  const db = supabaseAdmin();
  let q = db.from("cards").select("id, board_id, boards!inner(code)").eq("is_template", false);
  const code = /^([A-Za-z0-9]{1,6})-(\d{1,6})$/.exec(ref);
  if (UUID_RE.test(ref)) q = q.eq("id", ref.toLowerCase());
  else if (code) q = q.eq("boards.code", code[1].toUpperCase()).eq("number", Number(code[2]));
  else throw new ApiError(404, "not_found", "Use a card id or a card code like TFV-042.");
  const { data } = await q.maybeSingle();
  if (!data) throw new ApiError(404, "not_found", "Card not found.");
  assertBoard(key, data.board_id);
  return { id: data.id, boardId: data.board_id };
}

/** A board by its id or its code (TEST). */
export async function findBoard(ref: string, key: ApiKey): Promise<{ id: string; code: string; name: string }> {
  const db = supabaseAdmin();
  const q = db.from("boards").select("id, code, name");
  const { data } = await (UUID_RE.test(ref) ? q.eq("id", ref.toLowerCase()) : q.eq("code", ref.toUpperCase())).maybeSingle();
  if (!data) throw new ApiError(404, "not_found", "Board not found.");
  assertBoard(key, data.id);
  return data;
}

/** Reads a JSON object body, or a clear 400. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  let v: unknown;
  try { v = await request.json(); } catch { throw new ApiError(400, "bad_json", "The body must be JSON."); }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new ApiError(400, "bad_json", "The body must be a JSON object.");
  return v as Record<string, unknown>;
}

/** Turns a database error from api_card into an API error. */
export function dbError(e: { code?: string; message?: string } | null): ApiError {
  const msg = e?.message || "Something went wrong.";
  switch (e?.code) {
    case "P0002": return new ApiError(404, "not_found", msg);
    case "42501": return new ApiError(403, "forbidden", msg);
    case "P0001": return new ApiError(409, "not_ready", msg);                        // Ready-to-publish gate
    case "23514":
      return new ApiError(400, "invalid", /title_chosen_filled/.test(msg)
        ? "The chosen title cannot be empty. Fill it, or choose another title first."
        : "One of the values is not allowed here. Check the field rules in /api/v1/openapi.json.");
    case "22023": case "22P02": case "22007": case "22008": case "23502":
      return new ApiError(400, "invalid", msg);
    default: return new ApiError(500, "server_error", "Something went wrong on our side. Please try again.");
  }
}

/** Runs a handler and turns thrown errors into JSON answers. */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try { return await run(); }
  catch (e) {
    if (e instanceof ApiError) return fail(e.status, e.code, e.message);
    console.error("api/v1:", e);
    return fail(500, "server_error", "Something went wrong on our side. Please try again.");
  }
}

/** POST with an optional Idempotency-Key: the same key within 24 hours returns the first answer. */
export async function idempotent(request: Request, key: ApiKey, run: () => Promise<{ status: number; body: unknown }>): Promise<Response> {
  const idem = (request.headers.get("idempotency-key") ?? "").trim();
  if (!idem) { const r = await run(); return ok(r.body, r.status); }
  if (idem.length > 200) throw new ApiError(400, "invalid", "Idempotency-Key is too long (200 characters at most).");
  const db = supabaseAdmin();
  const { data: seen } = await db.from("api_idempotency").select("status, body").eq("key_id", key.id).eq("idem_key", idem).maybeSingle();
  if (seen) return Response.json(seen.body, { status: seen.status, headers: { ...HEADERS, "Idempotent-Replay": "true" } });
  const r = await run();
  if (r.status < 500) await db.from("api_idempotency").upsert({ key_id: key.id, idem_key: idem, status: r.status, body: (r.body ?? {}) as NonNullable<Json> }, { onConflict: "key_id,idem_key", ignoreDuplicates: true });
  return ok(r.body, r.status);
}

const NO_CARD = "00000000-0000-0000-0000-000000000000"; // "create" has no card yet; api_card ignores it

/** Calls public.api_card as the key's admin. */
export async function cardWrite(key: ApiKey, op: "create" | "patch" | "move" | "published" | "file", cardId: string | null, args: Record<string, unknown>) {
  const { data, error } = await supabaseAdmin().rpc("api_card", { p_actor: key.ownerId, p_op: op, p_card: cardId ?? NO_CARD, p_args: args as Json });
  if (error) throw dbError(error);
  return data as { id: string; file_id?: string; replaced_keys?: string[] };
}

export type CardOp =
  | "comment" | "comment_delete" | "checklist" | "checklist_delete" | "item" | "item_set" | "item_delete"
  | "label_add" | "label_remove" | "member_add" | "member_remove" | "field" | "link" | "link_delete" | "script"
  | "archive" | "restore";

/** Phase 7B: calls public.api_do as the key's admin (comments, checklists, labels, ...). */
export async function cardDo(key: ApiKey, cardId: string, op: CardOp, args: Record<string, unknown> = {}) {
  const { data, error } = await supabaseAdmin().rpc("api_do", { p_actor: key.ownerId, p_card: cardId, p_op: op, p_args: args as Json });
  if (error) throw dbError(error);
  return data as { id: string };
}

/** Phase 7B: board-level writes (create a label). */
export type BoardOp = "label" | "label_update" | "label_delete" | "list_create" | "list_update" | "list_archive" | "list_restore";
export async function boardDo(key: ApiKey, boardId: string, op: BoardOp, args: Record<string, unknown>) {
  const { data, error } = await supabaseAdmin().rpc("api_board", { p_actor: key.ownerId, p_board: boardId, p_op: op, p_args: args as Json });
  if (error) throw dbError(error);
  return data as { id: string };
}

/** A path id that must be a UUID. */
export function pathId(v: string, what: string): string {
  if (!UUID_RE.test(v)) throw new ApiError(404, "not_found", `${what} not found.`);
  return v.toLowerCase();
}

/** Text from the body, trimmed, with a length limit. */
export function text(body: Record<string, unknown>, name: string, max: number, required = true): string | undefined {
  const v = body[name];
  if (v === undefined || v === null) { if (required) throw new ApiError(400, "invalid", `${name} is required.`); return undefined; }
  if (typeof v !== "string") throw new ApiError(400, "invalid", `${name} must be text.`);
  const t = v.trim();
  if (required && !t) throw new ApiError(400, "invalid", `${name} cannot be empty.`);
  if (t.length > max) throw new ApiError(400, "invalid", `${name} can have up to ${max} characters.`);
  return t;
}

/** Phase 7C: edit a comment the key's admin wrote, or copy a card. */
export async function cardExtra(key: ApiKey, cardId: string, op: "comment_edit" | "copy", args: Record<string, unknown>) {
  const { data, error } = await supabaseAdmin().rpc("api_card_extra", { p_actor: key.ownerId, p_card: cardId, p_op: op, p_args: args as Json });
  if (error) throw dbError(error);
  return data as { id: string };
}

/** A list by id, inside the key's boards. */
export async function findList(ref: string, key: ApiKey) {
  const { data } = await supabaseAdmin().from("lists").select("id, name, kind, color, position, board_id, archived_at")
    .eq("id", pathId(ref, "List")).maybeSingle();
  if (!data) throw new ApiError(404, "not_found", "List not found.");
  assertBoard(key, data.board_id);
  return data;
}
export const HOOK_FIELDS = "id, name, url, events, board_ids, active, last_status, last_at, created_at";
