// POST /api/v1/cards: creates a card in a normal list.
// Body: { "list_id": "...", "title": "...", ...any PATCH field }. Write key.
import { cardJson } from "@/lib/api/card-json";
import { patchArgs } from "@/lib/api/card-fields";
import { ApiError, apiAuth, assertBoard, cardWrite, handle, idempotent, readBody, UUID_RE } from "@/lib/api/server";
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
