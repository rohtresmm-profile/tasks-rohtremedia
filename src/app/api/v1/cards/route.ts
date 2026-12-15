// GET  /api/v1/cards?board=&list=&q=&label=&member=&due_before=&archived=&limit=: find cards (short form).
// POST /api/v1/cards: creates a card in a normal list.
// Body: { "list_id": "...", "title": "...", ...any PATCH field }. Write key.
import { CARD_BRIEF, cardBrief, cardJson } from "@/lib/api/card-json";
import { patchArgs } from "@/lib/api/card-fields";
import { ApiError, apiAuth, assertBoard, cardWrite, findBoard, handle, idempotent, ok, readBody, UUID_RE } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "write");
    return idempotent(request, key, async () => {
      const body = await readBody(request);
      const listId = String(body.list_id ?? "");
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!UUID_RE.test(listId)) throw new ApiError(400, "invalid", "list_id must be a list id (see GET /api/v1/boards/{board}/lists).");
      if (!title || title.length > 200) throw new ApiError(400, "invalid", "title is needed (200 characters at most).");
      const { data: list } = await supabaseAdmin().from("lists").select("board_id").eq("id", listId.toLowerCase()).maybeSingle();
      if (!list) throw new ApiError(404, "not_found", "That list no longer exists.");
      assertBoard(key, list.board_id);
      const rest = patchArgs(body, ["list_id", "title"]);
      const r = await cardWrite(key, "create", null, { ...rest, list_id: listId.toLowerCase(), title });
      return { status: 201, body: { card: await cardJson(r.id) } };
    });
  });
}

export function GET(request: Request) {
  return handle(async () => {
    const key = await apiAuth(request, "read");
    const sp = new URL(request.url).searchParams;
    const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 50));
    const db = supabaseAdmin();
    let q = db.from("cards").select(`${CARD_BRIEF}, board_id, archived_at, boards!inner(code)`)
      .eq("is_template", false).order("updated_at", { ascending: false }).limit(limit);
    const board = sp.get("board");
    if (board) q = q.eq("board_id", (await findBoard(board, key)).id);
    else if (key.boardIds) q = q.in("board_id", key.boardIds);
    const list = sp.get("list");
    if (list) { if (!UUID_RE.test(list)) throw new ApiError(400, "invalid", "list must be a list id."); q = q.eq("list_id", list.toLowerCase()); }
    const text = (sp.get("q") ?? "").trim().slice(0, 100).replace(/[%,()*\\]/g, " ");
    if (text) q = q.or(`title_a.ilike.%${text}%,title_b.ilike.%${text}%,title_c.ilike.%${text}%,description.ilike.%${text}%`);
    const due = sp.get("due_before");
    if (due) { if (Number.isNaN(Date.parse(due))) throw new ApiError(400, "invalid", "due_before must be an ISO date and time."); q = q.lte("due_at", new Date(due).toISOString()); }
    q = sp.get("archived") === "true" ? q.not("archived_at", "is", null) : q.is("archived_at", null);
    // label / member: only cards that carry them
    const label = sp.get("label"), member = sp.get("member");
    const NONE = "00000000-0000-0000-0000-000000000000";
    if (label) {
      if (!UUID_RE.test(label)) throw new ApiError(400, "invalid", "label must be a label id.");
      const { data: rows } = await db.from("card_labels").select("card_id").eq("label_id", label.toLowerCase()).limit(1000);
      q = q.in("id", [NONE, ...(rows ?? []).map((r) => r.card_id)]);
    }
    if (member) {
      if (!UUID_RE.test(member)) throw new ApiError(400, "invalid", "member must be a user id.");
      const { data: rows } = await db.from("card_members").select("card_id").eq("user_id", member.toLowerCase()).limit(1000);
      q = q.in("id", [NONE, ...(rows ?? []).map((r) => r.card_id)]);
    }
    const { data } = await q;
    const cards = (data ?? []).map((c) => ({ ...cardBrief((c.boards as unknown as { code: string }).code, c), board_id: c.board_id, archived: !!c.archived_at }));
    return ok({ cards });
  });
}
